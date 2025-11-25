// modifyQuotation.js
import QuotationAssistant from './quotationAssistant.js';
import fs from 'fs';
import path from 'path';
import 'dotenv/config';

/**
 * 🔄 Smart Quotation Modification Tool
 * Handles large quotations better by focusing on specific changes
 */

async function modifyQuotation(quotationId, action, featureName) {
  console.log(`🔄 Modifying quotation: ${quotationId}\n`);
  
  const quotationsDir = path.join(process.cwd(), 'quotations');
  const quotationPath = path.join(quotationsDir, `${quotationId}.json`);
  const metadataPath = path.join(quotationsDir, `${quotationId}_metadata.json`);
  
  // Check if files exist
  if (!fs.existsSync(quotationPath) || !fs.existsSync(metadataPath)) {
    console.error(`❌ Quotation files not found for: ${quotationId}`);
    return;
  }
  
  // Read current quotation
  const currentQuotation = JSON.parse(fs.readFileSync(quotationPath, 'utf8'));
  const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  
  console.log(`📋 Current features: ${currentQuotation.features.length}`);
  console.log(`🔧 Action: ${action}`);
  console.log(`📌 Feature: ${featureName}\n`);
  
  const assistant = new QuotationAssistant();
  let modifiedFeatures = [...currentQuotation.features];
  
  try {
    if (action === 'add') {
      // Find the feature in the template
      const allFeatures = assistant.featuresData.features;
      const featureToAdd = findFeatureByName(allFeatures, featureName);
      
      if (!featureToAdd) {
        console.error(`❌ Feature "${featureName}" not found in template`);
        return;
      }
      
      // Check if feature already exists
      const exists = findFeatureByName(modifiedFeatures, featureName);
      if (exists) {
        console.log(`⚠️  Feature "${featureName}" already exists in quotation`);
        return;
      }
      
      // Add the feature
      modifiedFeatures.push(featureToAdd);
      console.log(`✅ Added feature: ${featureName}`);
      
    } else if (action === 'remove') {
      // Remove the feature
      modifiedFeatures = modifiedFeatures.filter(f => f.name !== featureName);
      console.log(`✅ Removed feature: ${featureName}`);
      
    } else {
      console.error(`❌ Unknown action: ${action}. Use 'add' or 'remove'`);
      return;
    }
    
    // Validate hierarchical logic
    const validatedFeatures = assistant.validateHierarchicalLogic(modifiedFeatures);
    console.log(`✅ Validated ${validatedFeatures.length} features`);
    
    // Create new metadata
    const newMetadata = {
      quotationId: `QUO_${Date.now()}`,
      customerRequirements: metadata.customerRequirements,
      generatedAt: new Date().toISOString(),
      status: 'modified',
      version: parseFloat(metadata.version || '1.0') + 0.1,
      originalQuotationId: quotationId,
      modification: {
        action,
        feature: featureName,
        timestamp: new Date().toISOString()
      }
    };
    
    // Create features format
    const quotationInFeaturesFormat = {
      features: validatedFeatures
    };
    
    // Save modified quotation
    await assistant.saveQuotationToFile(newMetadata, quotationInFeaturesFormat);
    
    console.log(`\n🎉 Quotation modified successfully!`);
    console.log(`📁 New Quotation ID: ${newMetadata.quotationId}`);
    console.log(`📋 Features Count: ${currentQuotation.features.length} → ${validatedFeatures.length}`);
    
  } catch (error) {
    console.error('❌ Error modifying quotation:', error.message);
  }
}

function findFeatureByName(features, name) {
  for (const feature of features) {
    if (feature.name.toLowerCase() === name.toLowerCase()) {
      return feature;
    }
    if (feature.features && feature.features.length > 0) {
      const found = findFeatureByName(feature.features, name);
      if (found) return feature; // Return parent feature with the child
    }
  }
  return null;
}

// Get arguments from command line
const quotationId = process.argv[2];
const action = process.argv[3];
const featureName = process.argv.slice(4).join(' ');

if (!quotationId || !action || !featureName) {
  console.error('❌ Missing arguments');
  console.log('\nUsage:');
  console.log('  Add feature:    node modifyQuotation.js QUO_123 add "Feature Name"');
  console.log('  Remove feature: node modifyQuotation.js QUO_123 remove "Feature Name"');
  console.log('\nExamples:');
  console.log('  node modifyQuotation.js QUO_1760354281899 add "Newsletter"');
  console.log('  node modifyQuotation.js QUO_1760354281899 remove "About Us"');
  process.exit(1);
}

// Run modification
modifyQuotation(quotationId, action, featureName).catch(console.error);














