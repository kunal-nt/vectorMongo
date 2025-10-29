// validateQuotation.js
import fs from 'fs';
import path from 'path';

/**
 * 🔍 Quotation Validation Tool
 * Validates quotation output against features.json template
 * Checks: structure, feature names, IDs, hierarchy
 */

class QuotationValidator {
  constructor() {
    this.errors = [];
    this.warnings = [];
    this.stats = {
      totalFeatures: 0,
      validFeatures: 0,
      invalidFeatures: 0,
      missingIds: 0,
      wrongIds: 0,
      wrongNames: 0,
      hierarchyErrors: 0
    };
  }

  /** Load features template */
  loadTemplate() {
    const templatePath = path.join(process.cwd(), 'features.json');
    const template = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
    
    // Create a lookup map for quick validation
    this.templateMap = this.createFeatureMap(template.features);
    return template;
  }

  /** Create a map of all features with their IDs and hierarchies */
  createFeatureMap(features, parentPath = '') {
    const map = {};
    
    for (const feature of features) {
      const currentPath = parentPath ? `${parentPath} > ${feature.name}` : feature.name;
      
      map[feature.name] = {
        id: feature.id,
        description: feature.description,
        childType: feature.childType,
        hasChildren: !!(feature.features && feature.features.length > 0),
        childCount: feature.features?.length || 0,
        path: currentPath,
        parentPath: parentPath,
        fullFeature: feature
      };
      
      // Recursively map children
      if (feature.features && feature.features.length > 0) {
        const childMap = this.createFeatureMap(feature.features, currentPath);
        Object.assign(map, childMap);
      }
    }
    
    return map;
  }

  /** Validate quotation structure */
  validateStructure(quotation) {
    console.log('📋 Validating Structure...\n');
    
    // Check if quotation has features array
    if (!quotation.features) {
      this.errors.push({
        type: 'STRUCTURE',
        severity: 'CRITICAL',
        message: 'Quotation is missing "features" array',
        expected: '{ "features": [...] }',
        actual: JSON.stringify(quotation).substring(0, 100)
      });
      return false;
    }
    
    // Check if features is an array
    if (!Array.isArray(quotation.features)) {
      this.errors.push({
        type: 'STRUCTURE',
        severity: 'CRITICAL',
        message: '"features" must be an array',
        expected: 'Array',
        actual: typeof quotation.features
      });
      return false;
    }
    
    // Check if features array is empty
    if (quotation.features.length === 0) {
      this.warnings.push({
        type: 'STRUCTURE',
        severity: 'WARNING',
        message: 'Features array is empty',
        suggestion: 'Use regenerateQuotation.js to fix this'
      });
      return false;
    }
    
    console.log('✅ Structure validation passed');
    return true;
  }

  /** Validate individual feature */
  validateFeature(feature, level = 0, parentName = '') {
    this.stats.totalFeatures++;
    const indent = '  '.repeat(level);
    let isValid = true;
    
    console.log(`${indent}🔍 Checking: ${feature.name}`);
    
    // Check if feature exists in template
    if (!this.templateMap[feature.name]) {
      this.errors.push({
        type: 'FEATURE_NAME',
        severity: 'ERROR',
        feature: feature.name,
        parent: parentName,
        message: `Feature "${feature.name}" does not exist in template`,
        suggestion: 'This feature name might be incorrect or custom-added'
      });
      this.stats.wrongNames++;
      isValid = false;
    } else {
      const templateFeature = this.templateMap[feature.name];
      
      // Validate ID
      if (!feature.id) {
        this.errors.push({
          type: 'MISSING_ID',
          severity: 'ERROR',
          feature: feature.name,
          parent: parentName,
          message: `Feature "${feature.name}" is missing ID`,
          expected: templateFeature.id
        });
        this.stats.missingIds++;
        isValid = false;
      } else if (feature.id !== templateFeature.id) {
        this.errors.push({
          type: 'WRONG_ID',
          severity: 'ERROR',
          feature: feature.name,
          parent: parentName,
          message: `Feature "${feature.name}" has wrong ID`,
          expected: templateFeature.id,
          actual: feature.id
        });
        this.stats.wrongIds++;
        isValid = false;
      }
      
      // Validate required fields
      const requiredFields = ['name', 'description', 'image'];
      for (const field of requiredFields) {
        if (!feature[field]) {
          this.errors.push({
            type: 'MISSING_FIELD',
            severity: 'ERROR',
            feature: feature.name,
            field: field,
            message: `Feature "${feature.name}" is missing required field "${field}"`
          });
          isValid = false;
        }
      }
      
      // Validate hierarchy
      if (templateFeature.hasChildren) {
        // Feature should have children in template
        if (!feature.features || feature.features.length === 0) {
          this.errors.push({
            type: 'MISSING_CHILDREN',
            severity: 'WARNING',
            feature: feature.name,
            parent: parentName,
            message: `Feature "${feature.name}" should have children according to template`,
            expected: `${templateFeature.childCount} children`,
            actual: '0 children'
          });
          this.stats.hierarchyErrors++;
        } else {
          // Validate single child rule
          if (templateFeature.childCount === 1 && feature.features.length !== 1) {
            this.errors.push({
              type: 'SINGLE_CHILD_RULE',
              severity: 'ERROR',
              feature: feature.name,
              parent: parentName,
              message: `Feature "${feature.name}" has single child in template but quotation has ${feature.features.length}`,
              expected: '1 child (must include)',
              actual: `${feature.features.length} children`
            });
            this.stats.hierarchyErrors++;
            isValid = false;
          }
          
          // Validate childType logic
          if (templateFeature.childType === 'radio' && feature.features.length > 1) {
            // For radio type, only one child should be selected (unless it has sub-features)
            const hasSubFeatures = feature.features.some(f => f.features && f.features.length > 0);
            if (!hasSubFeatures) {
              this.warnings.push({
                type: 'RADIO_TYPE',
                severity: 'WARNING',
                feature: feature.name,
                parent: parentName,
                message: `Feature "${feature.name}" is radio type but has ${feature.features.length} children selected`,
                suggestion: 'Radio type should typically have only one option selected'
              });
            }
          }
        }
      }
      
      // Validate description matches
      if (feature.description !== templateFeature.description) {
        this.warnings.push({
          type: 'DESCRIPTION_MISMATCH',
          severity: 'INFO',
          feature: feature.name,
          parent: parentName,
          message: `Feature "${feature.name}" has different description than template`,
          suggestion: 'Description might have been customized'
        });
      }
    }
    
    if (isValid) {
      this.stats.validFeatures++;
      console.log(`${indent}✅ Valid`);
    } else {
      this.stats.invalidFeatures++;
      console.log(`${indent}❌ Invalid`);
    }
    
    // Recursively validate children
    if (feature.features && feature.features.length > 0) {
      for (const child of feature.features) {
        this.validateFeature(child, level + 1, feature.name);
      }
    }
  }

  /** Generate validation report */
  generateReport() {
    console.log('\n' + '='.repeat(60));
    console.log('📊 VALIDATION REPORT');
    console.log('='.repeat(60) + '\n');
    
    // Statistics
    console.log('📈 Statistics:');
    console.log(`   Total Features Checked: ${this.stats.totalFeatures}`);
    console.log(`   ✅ Valid Features: ${this.stats.validFeatures}`);
    console.log(`   ❌ Invalid Features: ${this.stats.invalidFeatures}`);
    console.log(`   🔍 Missing IDs: ${this.stats.missingIds}`);
    console.log(`   🔍 Wrong IDs: ${this.stats.wrongIds}`);
    console.log(`   🔍 Wrong Names: ${this.stats.wrongNames}`);
    console.log(`   🔍 Hierarchy Errors: ${this.stats.hierarchyErrors}`);
    
    // Calculate score
    const totalIssues = this.errors.length + this.warnings.length;
    const score = this.stats.totalFeatures > 0 
      ? Math.round((this.stats.validFeatures / this.stats.totalFeatures) * 100)
      : 0;
    
    console.log(`\n🎯 Validation Score: ${score}%`);
    
    if (score === 100 && this.errors.length === 0) {
      console.log('✅ PERFECT! Quotation is fully compliant with template.\n');
    } else if (score >= 80) {
      console.log('✅ GOOD! Minor issues found.\n');
    } else if (score >= 60) {
      console.log('⚠️  NEEDS ATTENTION! Several issues found.\n');
    } else {
      console.log('❌ CRITICAL! Major issues found.\n');
    }
    
    // Errors
    if (this.errors.length > 0) {
      console.log(`\n❌ ERRORS (${this.errors.length}):\n`);
      this.errors.forEach((error, index) => {
        console.log(`${index + 1}. [${error.type}] ${error.severity}`);
        console.log(`   Feature: ${error.feature || 'N/A'}`);
        if (error.parent) console.log(`   Parent: ${error.parent}`);
        console.log(`   Issue: ${error.message}`);
        if (error.expected) console.log(`   Expected: ${error.expected}`);
        if (error.actual) console.log(`   Actual: ${error.actual}`);
        if (error.suggestion) console.log(`   💡 Suggestion: ${error.suggestion}`);
        console.log('');
      });
    }
    
    // Warnings
    if (this.warnings.length > 0) {
      console.log(`\n⚠️  WARNINGS (${this.warnings.length}):\n`);
      this.warnings.forEach((warning, index) => {
        console.log(`${index + 1}. [${warning.type}] ${warning.severity}`);
        console.log(`   Feature: ${warning.feature || 'N/A'}`);
        if (warning.parent) console.log(`   Parent: ${warning.parent}`);
        console.log(`   Issue: ${warning.message}`);
        if (warning.suggestion) console.log(`   💡 Suggestion: ${warning.suggestion}`);
        console.log('');
      });
    }
    
    return {
      score,
      stats: this.stats,
      errors: this.errors,
      warnings: this.warnings,
      isValid: this.errors.length === 0,
      isPerfect: score === 100 && this.errors.length === 0 && this.warnings.length === 0
    };
  }

  /** Validate complete quotation */
  validate(quotationId) {
    console.log(`🔍 Validating Quotation: ${quotationId}\n`);
    
    const quotationsDir = path.join(process.cwd(), 'quotations');
    const quotationPath = path.join(quotationsDir, `${quotationId}.json`);
    
    // Check if quotation exists
    if (!fs.existsSync(quotationPath)) {
      console.error(`❌ Quotation file not found: ${quotationPath}`);
      return null;
    }
    
    // Load template
    this.loadTemplate();
    console.log('✅ Template loaded\n');
    
    // Load quotation
    const quotation = JSON.parse(fs.readFileSync(quotationPath, 'utf8'));
    
    // Validate structure
    if (!this.validateStructure(quotation)) {
      return this.generateReport();
    }
    
    console.log('');
    
    // Validate each feature
    for (const feature of quotation.features) {
      this.validateFeature(feature, 0);
      console.log('');
    }
    
    // Generate report
    const report = this.generateReport();
    
    // Save report
    const reportPath = path.join(quotationsDir, `${quotationId}_validation_report.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`📁 Validation report saved: ${reportPath}\n`);
    
    return report;
  }
}

// Export for use in other scripts
export { QuotationValidator };

// Run validation if called directly
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`) {
  const quotationId = process.argv[2];

  if (!quotationId) {
    console.error('❌ Please provide a quotation ID');
    console.log('\nUsage:');
    console.log('  node validateQuotation.js QUO_1760354281899');
    console.log('\nExample:');
    console.log('  node validateQuotation.js QUO_1760356038036');
    process.exit(1);
  }

  const validator = new QuotationValidator();
  const report = validator.validate(quotationId);

  if (report) {
    process.exit(report.isValid ? 0 : 1);
  }
}
