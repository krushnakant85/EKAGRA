const dataQualityRepo = require('../repositories/dataQualityRepository');

class DataQualityService {
  /**
   * Run data quality analysis for user
   */
  async getDataQuality(userId) {
    const { issues, totalRecords } = await dataQualityRepo.scanQuality(userId);

    const categories = {
      duplicates: 0,
      suspicious: 0,
      incomplete: 0,
      orphans: 0
    };

    issues.forEach(issue => {
      if (categories[issue.category] !== undefined) {
        categories[issue.category]++;
      }
    });

    if (totalRecords === 0) {
      return {
        score: null,
        status: 'Not enough data to assess',
        issues: 0,
        totalRecords: 0,
        categories,
        items: [],
        formula: 'Data Quality Score requires historical records to evaluate.'
      };
    }

    // Transparent scoring formula:
    // Base 100 - weighted penalties clamped to [0, 100]
    // Penalties: Duplicate (-4), Suspicious (-5), Incomplete (-3), Orphan (-2)
    const penalty = Math.min(
      100,
      categories.duplicates * 4 +
      categories.suspicious * 5 +
      categories.incomplete * 3 +
      categories.orphans * 2
    );

    const score = Math.max(0, 100 - penalty);

    let status = 'Good';
    if (score >= 95) {
      status = 'Excellent';
    } else if (score >= 85) {
      status = 'Good';
    } else if (score >= 70) {
      status = 'Fair';
    } else {
      status = 'Needs Attention';
    }

    return {
      score,
      status,
      issues: issues.length,
      totalIssues: issues.length,
      totalRecords,
      categories,
      breakdown: categories,
      items: issues,
      formula: 'Score = max(0, 100 - (duplicates × 4 + suspicious × 5 + incomplete × 3 + orphans × 2))'
    };
  }
}

module.exports = new DataQualityService();
