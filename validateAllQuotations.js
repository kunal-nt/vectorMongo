// validateAllQuotations.js
import fs from 'fs';
import path from 'path';
import { QuotationValidator } from './validateQuotation.js';

/**
 * 🔍 Batch Quotation Validation Tool
 * Validates all quotations in the quotations directory
 */

async function validateAllQuotations() {
  console.log('🔍 BATCH QUOTATION VALIDATION\n');
  console.log('='.repeat(60) + '\n');
  
  const quotationsDir = path.join(process.cwd(), 'quotations');
  
  if (!fs.existsSync(quotationsDir)) {
    console.error('❌ Quotations directory not found');
    return;
  }
  
  // Get all quotation JSON files (exclude metadata and validation reports)
  const files = fs.readdirSync(quotationsDir);
  const quotationFiles = files.filter(file => 
    file.endsWith('.json') && 
    !file.includes('_metadata') && 
    !file.includes('_validation_report') &&
    !file.includes('analysis-report')
  );
  
  if (quotationFiles.length === 0) {
    console.log('❌ No quotation files found');
    return;
  }
  
  console.log(`📁 Found ${quotationFiles.length} quotation(s) to validate\n`);
  
  const results = [];
  
  for (const file of quotationFiles) {
    const quotationId = file.replace('.json', '');
    console.log(`\n${'='.repeat(60)}`);
    console.log(`Validating: ${quotationId}`);
    console.log('='.repeat(60) + '\n');
    
    const validator = new QuotationValidator();
    const report = validator.validate(quotationId);
    
    if (report) {
      results.push({
        quotationId,
        score: report.score,
        isValid: report.isValid,
        isPerfect: report.isPerfect,
        errors: report.errors.length,
        warnings: report.warnings.length,
        totalFeatures: report.stats.totalFeatures
      });
    }
  }
  
  // Generate summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 BATCH VALIDATION SUMMARY');
  console.log('='.repeat(60) + '\n');
  
  const totalQuotations = results.length;
  const perfectQuotations = results.filter(r => r.isPerfect).length;
  const validQuotations = results.filter(r => r.isValid).length;
  const invalidQuotations = results.filter(r => !r.isValid).length;
  const avgScore = results.reduce((sum, r) => sum + r.score, 0) / totalQuotations;
  
  console.log(`📋 Total Quotations: ${totalQuotations}`);
  console.log(`✅ Perfect (100%, no warnings): ${perfectQuotations}`);
  console.log(`✅ Valid (no errors): ${validQuotations}`);
  console.log(`❌ Invalid (has errors): ${invalidQuotations}`);
  console.log(`📊 Average Score: ${avgScore.toFixed(1)}%\n`);
  
  // Show individual results
  console.log('📊 Individual Results:\n');
  results.forEach((result, index) => {
    const status = result.isPerfect ? '🌟 PERFECT' : 
                   result.isValid ? '✅ VALID' : 
                   '❌ INVALID';
    
    console.log(`${index + 1}. ${result.quotationId}`);
    console.log(`   Status: ${status}`);
    console.log(`   Score: ${result.score}%`);
    console.log(`   Features: ${result.totalFeatures}`);
    console.log(`   Errors: ${result.errors}`);
    console.log(`   Warnings: ${result.warnings}`);
    console.log('');
  });
  
  // Save summary
  const summaryPath = path.join(quotationsDir, 'validation_summary.json');
  const summary = {
    timestamp: new Date().toISOString(),
    totalQuotations,
    perfectQuotations,
    validQuotations,
    invalidQuotations,
    averageScore: avgScore,
    results
  };
  
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
  console.log(`📁 Summary saved: ${summaryPath}\n`);
  
  return summary;
}

// Run batch validation
validateAllQuotations().catch(console.error);














