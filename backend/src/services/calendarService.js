const calendarRepository = require('../repositories/calendarRepository');

class CalendarService {
  /**
   * Convert IST date strings to UTC boundaries and local strings for DB querying.
   */
  async getCalendarEvents(userId, startIstStr, endIstStr, typesArray) {
    // Basic validation
    if (!startIstStr || !endIstStr) {
      throw new Error('Start and end dates are required (YYYY-MM-DD)');
    }

    const startRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!startRegex.test(startIstStr) || !startRegex.test(endIstStr)) {
      throw new Error('Invalid date format, use YYYY-MM-DD');
    }

    // Maximum range enforcement (31 days)
    const startDate = new Date(startIstStr + 'T00:00:00Z');
    const endDate = new Date(endIstStr + 'T00:00:00Z');

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      throw new Error('Invalid dates provided');
    }

    if (endDate < startDate) {
      throw new Error('End date cannot be before start date');
    }

    const diffDays = Math.round((endDate - startDate) / (1000 * 60 * 60 * 24));
    if (diffDays > 35) { // allowed max ~ 31, but give small buffer if user clicks Next Week
      throw new Error('Date range exceeds maximum allowed limit (31 days)');
    }

    // Convert IST date boundaries to UTC boundaries for exact time matching
    // IST is UTC +05:30. So 00:00:00 IST is 18:30:00 UTC (previous day).
    // And 23:59:59 IST is 18:29:59 UTC (same day).

    const startIstMs = startDate.getTime() - (5.5 * 60 * 60 * 1000); // Shift backward to get UTC equivalent
    const endIstMs = endDate.getTime() + (24 * 60 * 60 * 1000) - 1000 - (5.5 * 60 * 60 * 1000);

    const startUtcStr = new Date(startIstMs).toISOString().replace('T', ' ').substring(0, 19);
    const endUtcStr = new Date(endIstMs).toISOString().replace('T', ' ').substring(0, 19);

    const events = await calendarRepository.getEvents(
      userId, 
      startUtcStr, 
      endUtcStr, 
      startIstStr, 
      endIstStr, 
      typesArray
    );

    // Normalize events and formatting
    return events.map(e => ({
      ...e,
      // Ensure Date objects are ISO strings
      start: e.start instanceof Date ? e.start.toISOString() : e.start,
      end: e.end instanceof Date ? e.end.toISOString() : (e.end || null)
    }));
  }
}

module.exports = new CalendarService();
