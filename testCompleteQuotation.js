// testCompleteQuotation.js
import QuotationAssistant from './quotationAssistant.js';
import 'dotenv/config';

async function testCompleteQuotation() {
  console.log('🧪 Testing Complete Quotation Flow...\n');
  
  const assistant = new QuotationAssistant();
  
  // Simulate a complete conversation
  const conversation = [
    "I need a single vendor platform",
    "I sell clothing and accessories online",
    "I want COD and RazorPay payment options",
    "I need basic features like product catalog and cart"
  ];
  
  console.log('📝 Simulating conversation:');
  
  for (let i = 0; i < conversation.length; i++) {
    console.log(`\n👤 Customer: "${conversation[i]}"`);
    console.log('🤖 Assistant:');
    
    try {
      let response = '';
      for await (const chunk of assistant.getQuotationResponse(conversation[i])) {
        response += chunk;
        process.stdout.write(chunk);
      }
      
      console.log('\n');
      
      // Check status after each message
      const status = assistant.getQuotationStatus();
      console.log(`📊 Phase: ${status.phase}`);
      
      if (status.hasQuotation) {
        console.log('\n🎉 QUOTATION COMPLETED!');
        break;
      }
      
    } catch (error) {
      console.error('❌ Error:', error.message);
    }
  }
  
  console.log('\n🎯 Test completed!');
}

// Run the test
testCompleteQuotation().catch(console.error);


