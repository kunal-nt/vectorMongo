// analyzeQuotations.js
import fs from 'fs';
import path from 'path';

/**
 * 📊 Quotation Analysis Utility
 * Helps analyze all generated quotations
 */

function analyzeQuotations() {
  console.log('📊 QUOTATION ANALYSIS UTILITY\n');
  
  const quotationsDir = path.join(process.cwd(), 'quotations');
  
  if (!fs.existsSync(quotationsDir)) {
    console.log('❌ No quotations directory found. Generate some quotations first!');
    return;
  }
  
  const files = fs.readdirSync(quotationsDir);
  const jsonFiles = files.filter(file => file.endsWith('.json'));
  
  if (jsonFiles.length === 0) {
    console.log('❌ No quotation files found. Generate some quotations first!');
    return;
  }
  
  console.log(`📁 Found ${jsonFiles.length} quotation(s):\n`);
  
  const analysis = {
    totalQuotations: jsonFiles.length,
    featureFrequency: {},
    businessTypes: {},
    averageFeatures: 0,
    quotations: []
  };
  
  jsonFiles.forEach((file, index) => {
    try {
      const filePath = path.join(quotationsDir, file);
      const quotation = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      
      console.log(`${index + 1}. ${quotation.quotationId}`);
      console.log(`   📅 Generated: ${new Date(quotation.generatedAt).toLocaleString()}`);
      console.log(`   🏢 Business: ${quotation.customerRequirements.businessType || 'N/A'}`);
      console.log(`   📊 Features: ${quotation.selectedFeatures.length}`);
      console.log(`   🎯 Confidence: ${(quotation.customerRequirements.confidence * 100).toFixed(1)}%`);
      
      // Count feature frequency
      quotation.selectedFeatures.forEach(feature => {
        analysis.featureFrequency[feature.name] = (analysis.featureFrequency[feature.name] || 0) + 1;
      });
      
      // Count business types
      const businessType = quotation.customerRequirements.businessType || 'Unknown';
      analysis.businessTypes[businessType] = (analysis.businessTypes[businessType] || 0) + 1;
      
      analysis.quotations.push(quotation);
      console.log('');
      
    } catch (error) {
      console.error(`❌ Error reading ${file}:`, error.message);
    }
  });
  
  // Calculate averages
  analysis.averageFeatures = analysis.quotations.reduce((sum, q) => sum + q.selectedFeatures.length, 0) / analysis.quotations.length;
  
  // Display summary
  console.log('📈 SUMMARY ANALYSIS\n');
  console.log(`📊 Total Quotations: ${analysis.totalQuotations}`);
  console.log(`📊 Average Features per Quotation: ${analysis.averageFeatures.toFixed(1)}`);
  console.log(`📊 Date Range: ${getDateRange(analysis.quotations)}\n`);
  
  console.log('🏢 BUSINESS TYPES:');
  Object.entries(analysis.businessTypes)
    .sort(([,a], [,b]) => b - a)
    .forEach(([type, count]) => {
      console.log(`   ${type}: ${count} quotation(s)`);
    });
  
  console.log('\n🔥 MOST POPULAR FEATURES:');
  Object.entries(analysis.featureFrequency)
    .sort(([,a], [,b]) => b - a)
    .slice(0, 10)
    .forEach(([feature, count]) => {
      console.log(`   ${feature}: ${count} quotation(s)`);
    });
  
  console.log('\n📁 Files saved in:');
  console.log(`   📄 JSON files: ${quotationsDir}/*.json`);
  console.log(`   📝 Markdown files: ${quotationsDir}/*.md`);
  
  // Save analysis report
  const analysisReport = {
    generatedAt: new Date().toISOString(),
    summary: {
      totalQuotations: analysis.totalQuotations,
      averageFeatures: analysis.averageFeatures,
      dateRange: getDateRange(analysis.quotations)
    },
    businessTypes: analysis.businessTypes,
    featureFrequency: analysis.featureFrequency,
    quotations: analysis.quotations.map(q => ({
      id: q.quotationId,
      businessType: q.customerRequirements.businessType,
      featuresCount: q.selectedFeatures.length,
      confidence: q.customerRequirements.confidence,
      generatedAt: q.generatedAt
    }))
  };
  
  const reportPath = path.join(quotationsDir, 'analysis-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(analysisReport, null, 2));
  console.log(`\n📊 Analysis report saved: ${reportPath}`);
}

function getDateRange(quotations) {
  if (quotations.length === 0) return 'N/A';
  
  const dates = quotations.map(q => new Date(q.generatedAt));
  const minDate = new Date(Math.min(...dates));
  const maxDate = new Date(Math.max(...dates));
  
  if (minDate.getTime() === maxDate.getTime()) {
    return minDate.toLocaleDateString();
  }
  
  return `${minDate.toLocaleDateString()} - ${maxDate.toLocaleDateString()}`;
}

// Run analysis
analyzeQuotations();














