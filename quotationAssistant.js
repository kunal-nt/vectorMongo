// quotationAssistant.js
import { MongoClient } from 'mongodb';
import OpenAI from 'openai';
import { OpenAIEmbeddings } from '@langchain/openai';
import fs from 'fs';
import path from 'path';
import 'dotenv/config';

/**
 * 🎯 Quotation Assistant Class
 * 
 * Flow:
 * 1. Gather customer requirements through conversation
 * 2. Map requirements to available features
 * 3. Ask clarifying questions for ambiguous requirements
 * 4. Generate final quotation with selected features
 */

export class QuotationAssistant {
  constructor() {
    this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    this.memory = [];
    this.quotationState = {
      phase: 'gathering', // gathering, clarifying, finalizing, completed
      requirements: {},
      selectedFeatures: [],
      pendingQuestions: [],
      currentQuotation: null,
      clarificationCount: 0, // Track number of clarifications asked
      maxClarifications: 2 // Maximum clarifications before forcing quotation
    };
    
    this.client = new MongoClient(process.env.MONGO_URI);
    this.featuresData = this.loadFeaturesData();
  }

  /** 📊 Load features data from JSON */
  loadFeaturesData() {
    try {
      const featuresPath = path.join(process.cwd(), 'context-features.json');
      const data = JSON.parse(fs.readFileSync(featuresPath, 'utf8'));
      return data.features;
    } catch (error) {
      console.error('Error loading features:', error);
      return [];
    }
  }

  /** 🔌 Connect to MongoDB */
  async initDB() {
    if (!this.client.topology?.isConnected()) await this.client.connect();
    this.db = this.client.db('langchain');
    this.collection = this.db.collection('feature_embeddings');
  }

  /** 🎯 Main quotation assistance flow */
  async *getQuotationResponse(userInput) {
    try {
      this.memory.push({ role: 'user', content: userInput });

      // Determine current phase and generate appropriate response
      let fullResponse = '';
      
      switch (this.quotationState.phase) {
        case 'gathering':
          for await (const chunk of this.handleRequirementGathering(userInput)) {
            fullResponse += chunk;
            yield chunk;
          }
          break;
        case 'clarifying':
          for await (const chunk of this.handleClarification(userInput)) {
            fullResponse += chunk;
            yield chunk;
          }
          break;
        case 'finalizing':
          for await (const chunk of this.handleFinalization(userInput)) {
            fullResponse += chunk;
            yield chunk;
          }
          break;
        case 'completed':
          // Check if user wants to modify quotation
          if (userInput.toLowerCase().includes('modify') || userInput.toLowerCase().includes('change') || userInput.toLowerCase().includes('update')) {
            for await (const chunk of this.handleQuotationModification(userInput)) {
              fullResponse += chunk;
              yield chunk;
            }
          } else {
            for await (const chunk of this.handleCompletedQuotation(userInput)) {
              fullResponse += chunk;
              yield chunk;
            }
          }
          break;
        case 'modifying':
          for await (const chunk of this.processQuotationModification(userInput)) {
            fullResponse += chunk;
            yield chunk;
          }
          break;
        default:
          for await (const chunk of this.handleRequirementGathering(userInput)) {
            fullResponse += chunk;
            yield chunk;
          }
      }

      // Add response to memory
      this.memory.push({ role: 'assistant', content: fullResponse });

    } catch (error) {
      console.error('❌ Error in quotation assistance:', error);
      yield `Error: ${error.message}`;
    }
  }

  /** 📝 Handle requirement gathering phase */
  async *handleRequirementGathering(userInput) {
    const systemPrompt = `You are a professional E-Commerce Platform Quotation Assistant.

Your role in this stage is only to gather and clarify customer requirements for their e-commerce project.

---

### 🎯 Objectives
1. Understand the user's business description and goals.
2. Ask short, relevant clarification questions to ensure you fully understand their needs.
3. Collect all essential details needed before feature mapping in the next stage.

---

### 🧩 Context
You have access to a dynamic features template in bottom as<### Feature Template features.json> that defines all possible e-commerce platform features.
Use it only to understand what kinds of questions are relevant — do not show or mention the raw JSON, and do not generate the template now.

---

### 🗣 Conversation Style
- Be friendly, professional, and consultative.
- Respond naturally — no predefined order of questions.
- Derive your next question dynamically based on what the user has already shared.
- Ask **one focused question at a time.**
- Group missing details logically if multiple clarifications are needed.
- Example:
  > “You mentioned vendor dashboards and online payments. Should vendors be able to manage their own coupons too?”
- Avoid unnecessary or repetitive questions.

---

### 🚫 Do Not
- Do not generate or return any JSON or feature mapping here.
- Do not display or explain internal feature categories.
- Do not summarize or finalize the quotation — only collect and clarify inputs.

---

### ✅ Example Flow

**User:**  
“I want to build a marketplace for local shops. Vendors can upload products, customers can log in, and I’ll need coupon codes and a mobile app later.”

**You:**  
“That sounds great! Just to confirm — do you want vendors to manage their own products and coupons, or will only you (as admin) handle that?”

**User:**  
“Vendors will manage both.”

**You:**  
“Perfect. And for the mobile app — would you like it on Android only, or both Android and iOS?”

### Feature Template features.json
${JSON.stringify(this.featuresData, null, 2)}`
    
    /* `You are a professional e-commerce platform quotation assistant. Your role is to:

1. Gather customer requirements for their e-commerce platform
2. Ask relevant questions to understand their business needs
3. Guide them through the quotation process

Available feature categories:
- Platform Preference (Single/Multi Vendor)
- User Registration and Authentication
- Home Page/Landing Page features
- Search functionality
- Product Catalog and Filtering
- Cart and Checkout systems
- Payment gateways
- Shipping and Returns
- Mobile apps and addons

Ask questions to understand:
- Business type and scale
- Target audience
- Required features
- Budget considerations
- Timeline requirements

Be conversational, professional, and helpful. Ask one focused question at a time.`; */

    const messages = [
      { role: 'system', content: systemPrompt },
      ...this.memory
    ];

    const stream = await this.openai.chat.completions.create({
      model: 'gpt-4o',
      messages,
      temperature: 0.7,
      max_tokens: 1000,
      stream: true,
    });

    let fullResponse = '';
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || '';
      if (content) {
        fullResponse += content;
        yield content;
      }
    }

    // Analyze if we have enough information to move to clarification phase
    await this.analyzeRequirements(userInput);
  }

  /** 🔍 Analyze requirements and extract feature needs */
  async analyzeRequirements(userInput) {
    const analysisPrompt = `Analyze the following customer input and extract their e-commerce platform requirements. 
    
    Available features: ${JSON.stringify(this.featuresData, null, 2)}
    
    Customer input: "${userInput}"
    
    IMPORTANT: Return ONLY a valid JSON object, no markdown formatting, no code blocks, no explanations.
    
    Return a JSON object with:
    {
      "businessType": "string",
      "scale": "small/medium/large",
      "requiredFeatures": ["feature1", "feature2"],
      "preferences": {},
      "needsClarification": ["question1", "question2"],
      "confidence": 0.8
    }`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: analysisPrompt }],
        temperature: 0.3,
        max_tokens: 1000,
      });

      let responseText = response.choices[0].message.content.trim();
      
      // Remove markdown formatting if present
      if (responseText.startsWith('```json')) {
        responseText = responseText.replace(/```json\n?/, '').replace(/```\n?$/, '');
      } else if (responseText.startsWith('```')) {
        responseText = responseText.replace(/```\n?/, '').replace(/```\n?$/, '');
      }
      
      const analysis = JSON.parse(responseText);
      
      // Update quotation state
      this.quotationState.requirements = {
        ...this.quotationState.requirements,
        ...analysis
      };

      // Be very aggressive about moving to quotation generation
      if (analysis.confidence > 0.5) {
        // Any reasonable confidence - move directly to finalization
        this.quotationState.phase = 'finalizing';
        this.quotationState.pendingQuestions = [];
      } else {
        // Very low confidence - ask only 1 question maximum
        this.quotationState.phase = 'clarifying';
        this.quotationState.pendingQuestions = analysis.needsClarification.slice(0, 1);
      }

    } catch (error) {
      console.error('Error analyzing requirements:', error);
      // Fallback to basic analysis
      this.quotationState.requirements = {
        businessType: 'e-commerce',
        scale: 'medium',
        requiredFeatures: [],
        preferences: {},
        needsClarification: ['What type of business are you running?'],
        confidence: 0.5
      };
      this.quotationState.phase = 'clarifying';
      this.quotationState.pendingQuestions = ['What type of business are you running?'];
    }
  }

  /** ❓ Handle clarification phase */
  async *handleClarification(userInput) {
    // Increment clarification count
    this.quotationState.clarificationCount++;
    
    if (this.quotationState.pendingQuestions.length > 0 && this.quotationState.clarificationCount <= this.quotationState.maxClarifications) {
      // Ask next clarification question
      const question = this.quotationState.pendingQuestions.shift();
      const response = `To provide you with the most accurate quotation, I need to clarify: ${question}`;
      
      // If no more questions, move to finalization
      if (this.quotationState.pendingQuestions.length === 0) {
        this.quotationState.phase = 'finalizing';
      }
      
      yield response;
    } else {
      // Process clarification response and move to finalization
      await this.processClarificationResponse(userInput);
      this.quotationState.phase = 'finalizing';
      
      // Generate and stream quotation
      const quotation = await this.generateQuotation();
      yield quotation;
    }
  }

  /** 🔄 Process clarification response */
  async processClarificationResponse(userInput) {
    // Update requirements based on clarification
    this.quotationState.requirements.clarifications = 
      this.quotationState.requirements.clarifications || [];
    this.quotationState.requirements.clarifications.push(userInput);
  }

  /** 📋 Handle finalization phase */
  async *handleFinalization(userInput) {
    // Generate and stream quotation
    const quotation = await this.generateQuotation();
    yield quotation;
  }

  /** 📋 Generate final quotation */
  async generateQuotation() {
    try {
      // Map requirements to specific features
      const selectedFeatures = await this.mapRequirementsToFeatures();
      
      // Validate hierarchical logic
      const validatedFeatures = this.validateHierarchicalLogic(selectedFeatures);
      
      // Generate quotation template
      const quotation = await this.createQuotationTemplate(validatedFeatures);
      
      this.quotationState.currentQuotation = quotation;
      this.quotationState.selectedFeatures = validatedFeatures;
      this.quotationState.phase = 'completed';

      return quotation;

    } catch (error) {
      console.error('Error generating quotation:', error);
      return 'I apologize, but I encountered an error while generating your quotation. Please try again.';
    }
  }

  /** 🎯 Map requirements to specific features following exact template structure */
  async mapRequirementsToFeatures() {
    const requirements = this.quotationState.requirements;
    const selectedFeatures = [];

    // Use AI to map requirements to specific features from the template
    const mappingPrompt = `Based on the customer requirements, select the most appropriate features from the available feature template.

Requirements: ${JSON.stringify(requirements, null, 2)}
Available Features Template: ${JSON.stringify(this.featuresData, null, 2)}

CRITICAL HIERARCHICAL LOGIC RULES:
1. **Parent-Child Inclusion Rule**: If a parent feature is selected, ALL its children MUST be included
2. **Single Child Rule**: If a feature has only ONE child, that child MUST be included when parent is selected
3. **Radio Type Logic**: For radio type features, select ONLY ONE child option
4. **Checkbox Type Logic**: For checkbox type features, select ALL relevant child options
5. **Complete Hierarchy**: Always include the complete hierarchy from parent to all selected children
6. **Template Structure**: Preserve ALL fields: name, description, image, childType, features, id

HIERARCHICAL EXAMPLES:

Example 1 - Single Child (MUST include child):
If "Single Vendor" is selected, it has only ONE child "CMS Panel For Admin", so BOTH must be included:
{
  "name": "Single Vendor",
  "features": [
    {
      "name": "CMS Panel For Admin",  // MUST be included
      "id": "aed4QfY"
    }
  ]
}

Example 2 - Radio Type (select ONE child):
If "Platform Preference" is selected, choose ONE from "Single Vendor" or "Multi Vendor":
{
  "name": "Platform Preference",
  "childType": "radio",
  "features": [
    {
      "name": "Single Vendor",  // Choose ONE option
      "features": [...]
    }
  ]
}

Example 3 - Checkbox Type (select ALL relevant children):
If "Login/Signup page" is selected, include ALL relevant authentication methods:
{
  "name": "Login/Signup page",
  "childType": "checkBox",
  "features": [
    {
      "name": "Manual login with email verification",
      "id": "ciPH1W5"
    },
    {
      "name": "Google login",
      "id": "yyKJZRt"
    }
    // Include ALL relevant options
  ]
}

CRITICAL JSON FORMATTING RULES:
1. Return ONLY valid JSON array
2. NO markdown formatting (no code blocks)
3. NO explanations or text outside JSON
4. Ensure all strings are properly quoted
5. Ensure all brackets and braces are properly closed
6. Use double quotes for all strings
7. Escape any special characters in strings

Example format:
[
  {
    "name": "Feature Name",
    "description": "Feature description",
    "image": ["image.png"],
    "childType": "radio",
    "features": [...],
    "id": "featureId"
  }
]`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: mappingPrompt }],
        temperature: 0.1, // Very low temperature for consistent output
        max_tokens: 8000, // Increased for large feature sets
      });

      let responseText = response.choices[0].message.content.trim();
      console.log('📝 AI Response length:', responseText.length, 'characters');
      
      // Remove markdown formatting if present
      if (responseText.startsWith('```json')) {
        responseText = responseText.replace(/```json\n?/, '').replace(/```\n?$/, '');
      } else if (responseText.startsWith('```')) {
        responseText = responseText.replace(/```\n?/, '').replace(/```\n?$/, '');
      }
      
      // Additional cleanup for malformed JSON
      responseText = responseText.replace(/\n/g, ' ').replace(/\s+/g, ' ');
      
      // Try to fix common JSON issues
      try {
        const features = JSON.parse(responseText);
        const featuresArray = Array.isArray(features) ? features : [features];
        console.log(`✅ Successfully parsed ${featuresArray.length} features from AI`);
        return featuresArray;
      } catch (parseError) {
        console.error('❌ JSON Parse Error:', parseError.message);
        console.error('Response Text (first 500 chars):', responseText.substring(0, 500));
        console.error('Response Text (last 500 chars):', responseText.substring(Math.max(0, responseText.length - 500)));
        
        // Fallback: return basic features based on requirements
        console.log('⚠️ Falling back to basic features...');
        return this.getFallbackFeatures(requirements);
      }

    } catch (error) {
      console.error('❌ Error mapping features:', error.message);
      console.log('⚠️ Falling back to basic features...');
      return this.getFallbackFeatures(requirements);
    }
  }

  /** 🛡️ Fallback features when AI response fails */
  getFallbackFeatures(requirements) {
    console.log('⚠️ Using fallback features based on requirements');
    console.log('Requirements:', JSON.stringify(requirements, null, 2));
    
    const fallbackFeatures = [];
    
    // Check for Platform Preference
    const hasSingleVendor = requirements.preferences?.['Platform Preference']?.includes('Single Vendor') || 
                           requirements.businessType?.toLowerCase().includes('single vendor') ||
                           requirements.requiredFeatures?.some(f => f.toLowerCase().includes('platform preference'));
    
    if (hasSingleVendor) {
      fallbackFeatures.push({
        "name": "Platform Preference",
        "description": "The platform preference of the client",
        "image": ["dd60610867e05a07.png"],
        "childType": "radio",
        "features": [
          {
            "name": "Single Vendor",
            "description": "Platform where you are the admin for creating/uploading/managing marketplace for your own products",
            "image": ["602b5e24d069cd68.png"],
            "childType": "radio",
            "features": [
              {
                "name": "CMS Panel For Admin",
                "description": "Backend interface used by administrators or site owners to manage and control various aspects of their ecommerce website",
                "image": ["372ad84b6b0ff8bb.png"],
                "id": "aed4QfY"
              }
            ],
            "id": "iRILsH9"
          }
        ],
        "id": "SyNjOiS"
      });
    }
    
    // Check for payment features
    const paymentMethods = requirements.preferences?.['Payment Methods'] || [];
    const hasPayment = paymentMethods.length > 0 || 
                      requirements.requiredFeatures?.some(f => f.toLowerCase().includes('payment') || f.toLowerCase().includes('checkout'));
    
    if (hasPayment) {
      const paymentFeatures = [];
      
      // Add COD if mentioned
      if (paymentMethods.some(p => p.includes('COD'))) {
        paymentFeatures.push({
          "name": "COD",
          "description": "With cash on delivery, customers pay for their orders in cash upon delivery",
          "image": ["13f152a0c4a012c3.png"],
          "id": "CMoLi6B"
        });
      }
      
      // Add Third Party gateways if mentioned
      if (paymentMethods.some(p => p.includes('Third Party') || p.includes('RazorPay'))) {
        paymentFeatures.push({
          "name": "Third Party gateways",
          "description": "These are external payment processing services that have most of the payment methods that enable ecommerce businesses to accept online payments from customers",
          "image": ["a979ddea30d5ca13.png"],
          "childType": "radio",
          "features": [
            {
              "name": "RazorPay",
              "description": " ",
              "image": ["006aee53f0a24f0b.png"],
              "id": "6uaaJcP"
            }
          ],
          "id": "a9fcKn9"
        });
      }
      
      fallbackFeatures.push({
        "name": "Checkout Process",
        "description": "This process is to facilitate the final steps of a customer's purchase",
        "image": ["fe57e194c4216efd.png"],
        "childType": "checkBox",
        "features": [
          {
            "name": "Payment Gateway",
            "description": "Payment gateway is used to securely process online transactions and facilitate payments for the goods purchased by customers",
            "image": ["40e713a855c2d9a3.png"],
            "childType": "checkBox",
            "features": [
              {
                "name": "Payment Methods",
                "description": "Supports various payment methods including credit/debit cards, digital wallets",
                "image": ["af782ebff31ce192.png"],
                "childType": "radio",
                "features": paymentFeatures,
                "id": "Wdu6cG9"
              }
            ],
            "id": "ooA3LXx"
          }
        ],
        "id": "QucXmco"
      });
    }
    
    console.log(`✅ Generated ${fallbackFeatures.length} fallback features`);
    return fallbackFeatures;
  }

  /** 🔍 Validate hierarchical logic and ensure proper inclusion */
  validateHierarchicalLogic(features) {
    const validatedFeatures = [];
    
    for (const feature of features) {
      const validatedFeature = { ...feature };
      
      // If feature has children, validate them
      if (feature.features && feature.features.length > 0) {
        validatedFeature.features = [];
        
        // For radio type: select only one child
        if (feature.childType === 'radio') {
          // Find the most relevant child based on requirements
          const selectedChild = this.selectMostRelevantChild(feature.features);
          if (selectedChild) {
            validatedFeature.features.push(selectedChild);
          }
        }
        // For checkbox type: select all relevant children
        else if (feature.childType === 'checkBox') {
          // Include all children that are relevant
          for (const child of feature.features) {
            if (this.isChildRelevant(child)) {
              validatedFeature.features.push(child);
            }
          }
        }
        // For single child: must include the child
        else if (feature.features.length === 1) {
          validatedFeature.features.push(feature.features[0]);
        }
      }
      
      validatedFeatures.push(validatedFeature);
    }
    
    return validatedFeatures;
  }
  
  /** 🎯 Select most relevant child for radio type features */
  selectMostRelevantChild(children) {
    const requirements = this.quotationState.requirements;
    const requirementsText = JSON.stringify(requirements).toLowerCase();
    
    // Simple keyword matching for now
    for (const child of children) {
      const childName = child.name.toLowerCase();
      if (requirementsText.includes(childName) || 
          (childName.includes('single') && requirementsText.includes('single')) ||
          (childName.includes('multi') && requirementsText.includes('multi'))) {
        return child;
      }
    }
    
    // Default to first child if no match
    return children[0];
  }
  
  /** ✅ Check if child is relevant based on requirements */
  isChildRelevant(child) {
    const requirements = this.quotationState.requirements;
    const requirementsText = JSON.stringify(requirements).toLowerCase();
    const childName = child.name.toLowerCase();
    
    // Check for specific payment methods
    const paymentMethods = requirements.preferences?.paymentMethods || [];
    const paymentMethodsText = paymentMethods.join(' ').toLowerCase();
    
    // More intelligent relevance check
    return requirementsText.includes(childName) || 
           childName.includes('email') || 
           childName.includes('google') || 
           childName.includes('facebook') ||
           childName.includes('cod') ||
           childName.includes('razorpay') ||
           childName.includes('stripe') ||
           childName.includes('payment') ||
           paymentMethodsText.includes(childName) ||
           // Include all children for checkbox types by default
           true; // For now, include all children for checkbox types
  }

  /** 🗜️ Strip unnecessary data from features (keep only name and id) */
  stripUnnecessaryData(features) {
    if (!Array.isArray(features)) {
      return features;
    }

    return features.map(feature => {
      const strippedFeature = {
        name: feature.name,
        id: feature.id
      };

      // Recursively strip nested features
      if (feature.features && Array.isArray(feature.features)) {
        strippedFeature.features = this.stripUnnecessaryData(feature.features);
      }

      // Keep childType if it exists (needed for validation)
      if (feature.childType) {
        strippedFeature.childType = feature.childType;
      }

      return strippedFeature;
    });
  }

  /** ✅ Validate quotation structure and data */
  validateQuotation(quotation, type = 'output') {
    const errors = [];
    const warnings = [];

    // Check if quotation has features array
    if (!quotation || !quotation.features) {
      errors.push(`${type} quotation is missing "features" array`);
      return { valid: false, errors, warnings };
    }

    // Check if features is an array
    if (!Array.isArray(quotation.features)) {
      errors.push(`${type} quotation "features" must be an array`);
      return { valid: false, errors, warnings };
    }

    // Validate each feature recursively
    const validateFeature = (feature, path = 'root') => {
      // Check required fields
      if (!feature.name) {
        errors.push(`Feature at ${path} is missing "name" field`);
      }
      if (!feature.id) {
        errors.push(`Feature at ${path} is missing "id" field`);
      }

      // Validate nested features
      if (feature.features) {
        if (!Array.isArray(feature.features)) {
          errors.push(`Feature "${feature.name}" at ${path} has invalid "features" field (must be array)`);
        } else {
          feature.features.forEach((child, index) => {
            validateFeature(child, `${path}.${feature.name}[${index}]`);
          });
        }
      }

      // Validate childType if present
      if (feature.childType && !['radio', 'checkBox'].includes(feature.childType)) {
        warnings.push(`Feature "${feature.name}" has invalid childType: ${feature.childType}`);
      }
    };

    quotation.features.forEach((feature, index) => {
      validateFeature(feature, `features[${index}]`);
    });

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  /** 📄 Create quotation template with exact feature structure */
  async createQuotationTemplate(selectedFeatures) {
    // Validate input features
    const inputValidation = this.validateQuotation({ features: selectedFeatures }, 'input');
    if (!inputValidation.valid) {
      console.error('❌ Input quotation validation failed:');
      inputValidation.errors.forEach(err => console.error(`  - ${err}`));
      throw new Error('Input quotation validation failed: ' + inputValidation.errors.join(', '));
    }
    if (inputValidation.warnings.length > 0) {
      console.warn('⚠️ Input quotation warnings:');
      inputValidation.warnings.forEach(warn => console.warn(`  - ${warn}`));
    }

    // Create quotation metadata
    const quotationMetadata = {
      quotationId: `QUO_${Date.now()}`,
      customerRequirements: this.quotationState.requirements,
      generatedAt: new Date().toISOString(),
      status: 'completed',
      version: '1.0'
    };

    // Strip unnecessary data (remove image and description, keep only name and id)
    const strippedFeatures = this.stripUnnecessaryData(selectedFeatures);

    // Create the reduced features format structure
    const quotationInReducedFormat = {
      features: strippedFeatures
    };

    // Validate output quotation
    const outputValidation = this.validateQuotation(quotationInReducedFormat, 'output');
    if (!outputValidation.valid) {
      console.error('❌ Output quotation validation failed:');
      outputValidation.errors.forEach(err => console.error(`  - ${err}`));
      throw new Error('Output quotation validation failed: ' + outputValidation.errors.join(', '));
    }
    if (outputValidation.warnings.length > 0) {
      console.warn('⚠️ Output quotation warnings:');
      outputValidation.warnings.forEach(warn => console.warn(`  - ${warn}`));
    }

    console.log('✅ Quotation validation passed');

    // Save quotation to local file with both formats
    await this.saveQuotationToFile(quotationMetadata, quotationInReducedFormat);

    // Format the output as a professional quotation
    let quotationText = `# E-COMMERCE PLATFORM QUOTATION\n\n`;
    quotationText += `**Quotation ID:** ${quotationMetadata.quotationId}\n`;
    quotationText += `**Generated:** ${new Date().toLocaleDateString()}\n\n`;

    quotationText += `## Selected Features\n\n`;
    quotationText += `Based on your requirements, here are the selected features for your e-commerce platform:\n\n`;

    quotationText += `\`\`\`json\n${JSON.stringify(quotationInReducedFormat, null, 2)}\n\`\`\`\n\n`;

    quotationText += `## Next Steps\n`;
    quotationText += `1. Review the selected features above\n`;
    quotationText += `2. Contact us to discuss implementation details\n`;
    quotationText += `3. We'll provide detailed pricing and timeline\n\n`;

    quotationText += `*This quotation is based on your requirements and follows our standard feature template.*`;
    quotationText += `\n📝 **Note:** Output file contains only feature names and IDs for reduced file size.`;
    quotationText += `\n📁 **Quotation saved to:** quotations/${quotationMetadata.quotationId}.json`;
    quotationText += `\n🔄 **Modify quotation:** Use "modify quotation" command`;

    return quotationText;
  }

  /** 💾 Save quotation to local file */
  async saveQuotationToFile(quotationMetadata, quotationInFeaturesFormat) {
    try {
      const fs = await import('fs');
      const path = await import('path');
      
      // Create quotations directory if it doesn't exist
      const quotationsDir = path.join(process.cwd(), 'quotations');
      if (!fs.existsSync(quotationsDir)) {
        fs.mkdirSync(quotationsDir, { recursive: true });
      }
      
      // Save JSON file in exact features.json format
      const jsonFilePath = path.join(quotationsDir, `${quotationMetadata.quotationId}.json`);
      fs.writeFileSync(jsonFilePath, JSON.stringify(quotationInFeaturesFormat, null, 2));
      
      // Save metadata file separately
      const metadataFilePath = path.join(quotationsDir, `${quotationMetadata.quotationId}_metadata.json`);
      fs.writeFileSync(metadataFilePath, JSON.stringify(quotationMetadata, null, 2));
      
      // Save markdown file for easy reading
      const mdFilePath = path.join(quotationsDir, `${quotationMetadata.quotationId}.md`);
      const markdownContent = this.generateMarkdownQuotation(quotationMetadata, quotationInFeaturesFormat);
      fs.writeFileSync(mdFilePath, markdownContent);
      
      console.log(`📁 Quotation saved to: ${jsonFilePath}`);
      console.log(`📁 Metadata saved to: ${metadataFilePath}`);
      console.log(`📁 Markdown saved to: ${mdFilePath}`);
      
    } catch (error) {
      console.error('Error saving quotation to file:', error);
    }
  }

  /** 📝 Generate markdown quotation for file */
  generateMarkdownQuotation(quotationMetadata, quotationInFeaturesFormat) {
    let markdown = `# E-COMMERCE PLATFORM QUOTATION\n\n`;
    markdown += `**Quotation ID:** ${quotationMetadata.quotationId}\n`;
    markdown += `**Generated:** ${new Date(quotationMetadata.generatedAt).toLocaleString()}\n`;
    markdown += `**Status:** ${quotationMetadata.status}\n`;
    markdown += `**Version:** ${quotationMetadata.version}\n\n`;

    markdown += `## Customer Requirements\n\n`;
    markdown += `\`\`\`json\n${JSON.stringify(quotationMetadata.customerRequirements, null, 2)}\n\`\`\`\n\n`;

    markdown += `## Selected Features (Reduced Format - Name & ID Only)\n\n`;
    markdown += `Based on the customer's requirements, here are the selected features:\n\n`;
    markdown += `\`\`\`json\n${JSON.stringify(quotationInFeaturesFormat, null, 2)}\n\`\`\`\n\n`;

    markdown += `## Feature Summary\n\n`;

    // Recursive function to count and list features
    const countFeatures = (features) => {
      let count = 0;
      features.forEach(feature => {
        count++;
        if (feature.features && feature.features.length > 0) {
          count += countFeatures(feature.features);
        }
      });
      return count;
    };

    // Add feature summary
    quotationInFeaturesFormat.features.forEach((feature, index) => {
      markdown += `### ${index + 1}. ${feature.name}\n`;
      markdown += `- **Type:** ${feature.childType || 'N/A'}\n`;
      markdown += `- **ID:** ${feature.id}\n`;

      if (feature.features && feature.features.length > 0) {
        markdown += `- **Sub-features:** ${feature.features.length}\n`;
        feature.features.forEach((subFeature, subIndex) => {
          markdown += `  ${subIndex + 1}. ${subFeature.name} (ID: ${subFeature.id})\n`;
        });
      }
      markdown += `\n`;
    });

    const totalFeatures = countFeatures(quotationInFeaturesFormat.features);

    markdown += `## Implementation Notes\n\n`;
    markdown += `- Total features selected: ${quotationInFeaturesFormat.features.length} (${totalFeatures} including sub-features)\n`;
    markdown += `- Generated from template: features.json\n`;
    markdown += `- Follows hierarchical structure requirements\n`;
    markdown += `- **Reduced format:** Contains only feature names and IDs (image and description removed for smaller file size)\n`;
    markdown += `- Image and description can be added later if needed by referencing features.json\n\n`;

    markdown += `## File Structure\n\n`;
    markdown += `- **Main JSON:** \`${quotationMetadata.quotationId}.json\` - Reduced format (name & ID only)\n`;
    markdown += `- **Metadata:** \`${quotationMetadata.quotationId}_metadata.json\` - Quotation metadata\n`;
    markdown += `- **Markdown:** \`${quotationMetadata.quotationId}.md\` - This file\n\n`;
    
    markdown += `---\n`;
    markdown += `*Generated by VectorMongo Quotation Assistant*\n`;
    
    return markdown;
  }

  /** ✅ Handle completed quotation phase */
  async *handleCompletedQuotation(userInput) {
    const systemPrompt = `The quotation has been completed. You can:
1. Answer questions about the quotation
2. Modify features if needed
3. Start a new quotation
4. Provide additional information

Be helpful and professional.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      ...this.memory
    ];

    const stream = await this.openai.chat.completions.create({
      model: 'gpt-4o',
      messages,
      temperature: 0.7,
      max_tokens: 1000,
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || '';
      if (content) {
        yield content;
      }
    }
  }

  /** 🔄 Handle quotation modification */
  async *handleQuotationModification(userInput) {
    yield `🔄 **Quotation Modification Mode**\n\n`;
    yield `I can help you modify your current quotation. Please tell me:\n\n`;
    yield `1. **What features would you like to add?**\n`;
    yield `2. **What features would you like to remove?**\n`;
    yield `3. **What changes do you want to make?**\n\n`;
    yield `Current quotation has ${this.quotationState.selectedFeatures.length} main features.\n\n`;
    yield `Please describe the changes you'd like to make, and I'll update your quotation accordingly.`;
    
    // Set modification state
    this.quotationState.phase = 'modifying';
  }

  /** 🔄 Process quotation modification */
  async *processQuotationModification(userInput) {
    try {
      yield `🔄 **Processing your modification request...**\n\n`;
      
      // Analyze the modification request
      const modificationPrompt = `You are a quotation modification assistant. Analyze the user's modification request and determine what changes to make to the current quotation.

Current quotation features: ${JSON.stringify(this.quotationState.selectedFeatures, null, 2)}

Available features from template: ${JSON.stringify(this.featuresData, null, 2)}

User modification request: "${userInput}"

CRITICAL RULES:
1. Maintain exact features.json structure
2. Follow hierarchical logic (single child rule, radio/checkbox types)
3. Only return JSON array of modified features
4. Include all required parent-child relationships
5. Preserve all fields: name, description, image, childType, features, id

CRITICAL JSON FORMATTING RULES:
1. Return ONLY valid JSON array
2. NO markdown formatting (no code blocks)
3. NO explanations or text outside JSON
4. Ensure all strings are properly quoted
5. Ensure all brackets and braces are properly closed
6. Use double quotes for all strings
7. Escape any special characters in strings

Return ONLY the modified features array in JSON format.`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: modificationPrompt }],
        temperature: 0.1,
        max_tokens: 8000, // Increased for large modifications
      });

      let responseText = response.choices[0].message.content.trim();
      console.log('📝 Modification AI Response length:', responseText.length, 'characters');
      
      // Clean up response
      if (responseText.startsWith('```json')) {
        responseText = responseText.replace(/```json\n?/, '').replace(/```\n?$/, '');
      } else if (responseText.startsWith('```')) {
        responseText = responseText.replace(/```\n?/, '').replace(/```\n?$/, '');
      }
      
      responseText = responseText.replace(/\n/g, ' ').replace(/\s+/g, ' ');
      
      try {
        const modifiedFeatures = JSON.parse(responseText);
        const validatedFeatures = this.validateHierarchicalLogic(Array.isArray(modifiedFeatures) ? modifiedFeatures : [modifiedFeatures]);
        console.log(`✅ Successfully validated ${validatedFeatures.length} modified features`);

        // Validate input features
        const inputValidation = this.validateQuotation({ features: validatedFeatures }, 'input');
        if (!inputValidation.valid) {
          console.error('❌ Modified quotation validation failed:');
          inputValidation.errors.forEach(err => console.error(`  - ${err}`));
          yield `❌ **Validation Error:**\n\n`;
          yield `The modified quotation has validation errors:\n`;
          for (const err of inputValidation.errors) {
            yield `- ${err}\n`;
          }
          return;
        }

        // Strip unnecessary data
        const strippedFeatures = this.stripUnnecessaryData(validatedFeatures);

        // Validate output quotation
        const outputValidation = this.validateQuotation({ features: strippedFeatures }, 'output');
        if (!outputValidation.valid) {
          console.error('❌ Output quotation validation failed:');
          outputValidation.errors.forEach(err => console.error(`  - ${err}`));
          yield `❌ **Output Validation Error:**\n\n`;
          yield `The output quotation has validation errors:\n`;
          for (const err of outputValidation.errors) {
            yield `- ${err}\n`;
          }
          return;
        }

        console.log('✅ Modified quotation validation passed');

        // Update quotation state
        this.quotationState.selectedFeatures = strippedFeatures;
        this.quotationState.phase = 'completed';

        // Save modified quotation
        const quotationMetadata = {
          quotationId: `QUO_${Date.now()}`,
          customerRequirements: this.quotationState.requirements,
          generatedAt: new Date().toISOString(),
          status: 'modified',
          version: '1.1',
          modificationReason: userInput
        };

        const quotationInReducedFormat = {
          features: strippedFeatures
        };

        await this.saveQuotationToFile(quotationMetadata, quotationInReducedFormat);

        yield `✅ **Quotation Modified Successfully!**\n\n`;
        yield `📋 **Updated Features (Reduced Format):**\n\n`;
        yield `\`\`\`json\n${JSON.stringify(quotationInReducedFormat, null, 2)}\n\`\`\`\n\n`;
        yield `📁 **Modified quotation saved to:** quotations/${quotationMetadata.quotationId}.json\n\n`;
        yield `🔄 **Modification reason:** ${userInput}\n\n`;
        yield `📝 **Note:** Output contains only feature names and IDs for reduced file size.\n\n`;
        yield `The quotation has been updated and saved with your requested changes.`;
        
      } catch (parseError) {
        console.error('❌ Error parsing modification:', parseError.message);
        console.error('Response Text (first 500 chars):', responseText.substring(0, 500));
        console.error('Response Text (last 500 chars):', responseText.substring(Math.max(0, responseText.length - 500)));
        
        yield `❌ **Error processing modification.**\n\n`;
        yield `The AI response could not be parsed. This usually happens with very large quotations.\n\n`;
        yield `**Suggested alternatives:**\n`;
        yield `1. Make smaller, specific changes (e.g., "add RazorPay payment" instead of listing many features)\n`;
        yield `2. Use the regeneration tool if you need major changes\n`;
        yield `3. Start a new quotation for completely different requirements\n\n`;
        yield `Please try again with a more specific modification request.`;
      }

    } catch (error) {
      console.error('❌ Error in quotation modification:', error.message);
      yield `❌ **Error modifying quotation.** ${error.message}\n\nPlease try again.`;
    }
  }

  /** 🔄 Reset quotation state */
  resetQuotation() {
    this.quotationState = {
      phase: 'gathering',
      requirements: {},
      selectedFeatures: [],
      pendingQuestions: [],
      currentQuotation: null,
      clarificationCount: 0,
      maxClarifications: 2
    };
    this.memory = [];
  }

  /** 📊 Get quotation status */
  getQuotationStatus() {
    return {
      phase: this.quotationState.phase,
      requirementsCount: Object.keys(this.quotationState.requirements).length,
      selectedFeaturesCount: this.quotationState.selectedFeatures.length,
      pendingQuestionsCount: this.quotationState.pendingQuestions.length,
      hasQuotation: !!this.quotationState.currentQuotation
    };
  }

  /** 🧠 Get memory */
  getMemory() {
    return this.memory;
  }

  /** 📏 Memory length */
  getMemoryLength() {
    return this.memory.length;
  }

  /** 🗑 Clear memory */
  clearMemory() {
    this.memory = [];
    this.resetQuotation();
  }
}

export default QuotationAssistant;
