# 🔍 Quotation Validation Tool - Quick Reference

## Overview

The validation tool ensures your quotations match the `features.json` template exactly, checking structure, names, IDs, and hierarchical logic.

---

## Validation Checks

### ✅ What Gets Validated

1. **Structure**
   - Quotation has `{"features": [...]}` format
   - Features is a valid array
   - Features array is not empty

2. **Feature Names**
   - Every feature name exists in template
   - Names are spelled exactly as in template
   - No custom/unknown features

3. **Feature IDs**
   - Every feature has an ID
   - ID matches the template exactly
   - No missing or wrong IDs

4. **Required Fields**
   - `name` - Feature name
   - `description` - Feature description
   - `image` - Feature image array
   - `id` - Unique identifier

5. **Hierarchical Logic**
   - Single child rule enforced
   - Radio vs Checkbox types correct
   - Parent-child relationships valid

6. **Description Accuracy**
   - Descriptions match template (warning if different)

---

## Usage

### Single Quotation

```bash
node validateQuotation.js QUO_1760356038036
```

**Output Files:**
- `QUO_[id]_validation_report.json` - Detailed JSON report

### All Quotations

```bash
node validateAllQuotations.js
```

**Output Files:**
- `validation_summary.json` - Batch summary

---

## Understanding Results

### Score Levels

| Score | Status | Meaning |
|-------|--------|---------|
| 100% | 🌟 PERFECT | No errors, no warnings |
| 80-99% | ✅ GOOD | Minor issues (warnings only) |
| 60-79% | ⚠️ NEEDS ATTENTION | Several issues |
| <60% | ❌ CRITICAL | Major problems |

### Error Types

**CRITICAL (Must Fix):**
- `STRUCTURE` - Wrong file format
- `FEATURE_NAME` - Feature doesn't exist in template
- `MISSING_ID` - Feature has no ID
- `WRONG_ID` - Feature ID doesn't match template
- `SINGLE_CHILD_RULE` - Single child not included with parent

**WARNINGS (Optional Fix):**
- `RADIO_TYPE` - Multiple selections in radio type
- `MISSING_CHILDREN` - Parent missing expected children
- `DESCRIPTION_MISMATCH` - Description differs from template

---

## Example Output

### Perfect Quotation (100%)

```
🎯 Validation Score: 100%
✅ PERFECT! Quotation is fully compliant with template.

📈 Statistics:
   Total Features Checked: 101
   ✅ Valid Features: 101
   ❌ Invalid Features: 0
   🔍 Missing IDs: 0
   🔍 Wrong IDs: 0
```

### Quotation with Errors

```
🎯 Validation Score: 85%
⚠️ NEEDS ATTENTION! Several issues found.

❌ ERRORS (3):

1. [WRONG_ID] ERROR
   Feature: RazorPay
   Parent: Third Party gateways
   Issue: Feature "RazorPay" has wrong ID
   Expected: 6uaaJcP
   Actual: ABC123

2. [MISSING_ID] ERROR
   Feature: Newsletter
   Issue: Feature "Newsletter" is missing ID
   Expected: YMRZ63y
```

---

## Validation Report JSON Structure

```json
{
  "score": 100,
  "stats": {
    "totalFeatures": 101,
    "validFeatures": 101,
    "invalidFeatures": 0,
    "missingIds": 0,
    "wrongIds": 0,
    "wrongNames": 0,
    "hierarchyErrors": 0
  },
  "errors": [],
  "warnings": [],
  "isValid": true,
  "isPerfect": true
}
```

---

## Common Issues & Fixes

### Issue: Empty Features Array

**Error:**
```
Features array is empty
```

**Fix:**
```bash
node regenerateQuotation.js QUO_[id]
```

### Issue: Wrong Feature ID

**Error:**
```
Feature "RazorPay" has wrong ID
Expected: 6uaaJcP
Actual: ABC123
```

**Fix:**
Regenerate quotation or manually correct ID in JSON file

### Issue: Feature Name Not Found

**Error:**
```
Feature "Custom Feature" does not exist in template
```

**Fix:**
- Remove custom feature
- Or add it to `features.json` template first

### Issue: Single Child Rule Violation

**Error:**
```
Feature "Single Vendor" has single child but quotation has 0
```

**Fix:**
Ensure parent with single child always includes that child

---

## Integration with CI/CD

### Exit Codes

- `0` - Validation passed (no errors)
- `1` - Validation failed (has errors)

### Example CI Script

```bash
#!/bin/bash

# Validate all quotations
node validateAllQuotations.js

# Check if all are valid
if [ $? -eq 0 ]; then
  echo "✅ All quotations valid"
  exit 0
else
  echo "❌ Some quotations invalid"
  exit 1
fi
```

---

## Best Practices

1. **Validate After Generation**
   ```bash
   # Generate quotation
   # Then immediately validate
   node validateQuotation.js QUO_[latest_id]
   ```

2. **Regular Batch Validation**
   ```bash
   # Weekly/daily check
   node validateAllQuotations.js
   ```

3. **Pre-Deployment Validation**
   ```bash
   # Before deploying to production
   node validateAllQuotations.js
   # Only deploy if all pass
   ```

4. **Track Validation Scores**
   - Monitor `validation_summary.json`
   - Aim for 100% average score
   - Fix issues promptly

---

## Troubleshooting

### Validation Tool Not Working

**Check:**
1. `features.json` exists in project root
2. Quotation file exists in `quotations/` directory
3. Quotation file is valid JSON

### False Positives

If validation reports errors but quotation seems correct:
1. Check `features.json` is up-to-date
2. Verify feature names match exactly (case-sensitive)
3. Check for extra spaces in names

### Performance

For very large quotations (100+ features):
- Validation may take 5-10 seconds
- This is normal
- Report generation is comprehensive

---

*Last updated: October 13, 2025*
*Tool Version: 1.0*














