// regenerateQuotation.js
import QuotationAssistant from './quotationAssistant.js';
import fs from 'fs';
import path from 'path';
import 'dotenv/config';

/**
 * 🔄 Regenerate Quotation from Metadata
 * Use this when a quotation JSON is empty or corrupted
 */

async function regenerateQuotation(quotationId) {
  console.log(`🔄 Regenerating quotation: ${quotationId}\n`);
  
  const quotationsDir = path.join(process.cwd(), 'quotations');
  const metadataPath = path.join(quotationsDir, `${quotationId}_metadata.json`);
  
  // Check if metadata exists
  if (!fs.existsSync(metadataPath)) {
    console.error(`❌ Metadata file not found: ${metadataPath}`);
    return;
  }
  
  // Read metadata
  const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  console.log('📋 Customer Requirements:');
  console.log(JSON.stringify(metadata.customerRequirements, null, 2));
  
  // Create assistant instance
  const assistant = new QuotationAssistant();
  
  // Set the requirements
  assistant.quotationState.requirements = metadata.customerRequirements;
  assistant.quotationState.phase = 'finalizing';
  
  console.log('\n🤖 Regenerating quotation...\n');
  
  try {
    // Map requirements to features
    const selectedFeatures = await assistant.mapRequirementsToFeatures();
    console.log(`\n✅ Mapped ${selectedFeatures.length} features`);
    
    // Validate hierarchical logic
    const validatedFeatures = assistant.validateHierarchicalLogic(selectedFeatures);
    console.log(`✅ Validated ${validatedFeatures.length} features`);
    
    // Create new metadata
    const newMetadata = {
      quotationId: `QUO_${Date.now()}`,
      customerRequirements: metadata.customerRequirements,
      generatedAt: new Date().toISOString(),
      status: 'regenerated',
      version: '1.1',
      originalQuotationId: quotationId
    };
    
    // Create features format
    const quotationInFeaturesFormat = {
      features: validatedFeatures
    };
    
    // Save quotation
    await assistant.saveQuotationToFile(newMetadata, quotationInFeaturesFormat);
    
    console.log(`\n🎉 Quotation regenerated successfully!`);
    console.log(`📁 New Quotation ID: ${newMetadata.quotationId}`);
    console.log(`📋 Features Count: ${validatedFeatures.length}`);
    
    // Show the features
    console.log('\n📊 Selected Features:');
    console.log(JSON.stringify(quotationInFeaturesFormat, null, 2));
    
  } catch (error) {
    console.error('❌ Error regenerating quotation:', error.message);
  }
}

// Get quotation ID from command line
const quotationId = process.argv[2];

if (!quotationId) {
  console.error('❌ Please provide a quotation ID');
  console.log('Usage: node regenerateQuotation.js QUO_1760353793931');
  process.exit(1);
}

// Run regeneration
regenerateQuotation(quotationId).catch(console.error);














