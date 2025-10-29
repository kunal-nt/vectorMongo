// testQuotation.js
import QuotationAssistant from './quotationAssistant.js';
import 'dotenv/config';

async function testQuotationSystem() {
  console.log('🧪 Testing Quotation System...\n');
  
  const assistant = new QuotationAssistant();
  
  // Test 1: Single Vendor Platform Request
  console.log('📝 Test 1: Single Vendor Platform Request');
  console.log('Input: "I need a single vendor platform"');
  
  try {
    let response = '';
    for await (const chunk of assistant.getQuotationResponse("I need a single vendor platform")) {
      response += chunk;
      process.stdout.write(chunk);
    }
    
    console.log('\n\n✅ Test 1 completed successfully!\n');
    
    // Check quotation status
    const status = assistant.getQuotationStatus();
    console.log('📊 Quotation Status:', JSON.stringify(status, null, 2));
    
  } catch (error) {
    console.error('❌ Test 1 failed:', error.message);
  }
  
  console.log('\n🎯 Testing completed!');
}

// Run the test
testQuotationSystem().catch(console.error);


