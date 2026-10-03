const calendarService = require('../services/calendarService');
const { HTTP_STATUS } = require('../config/constants');

class CalendarController {
  getEvents = async (req, res) => {
    try {
      const userId = req.user.id;
      let { start, end, types } = req.query;

      if (!start || !end) {
        // Default to current day in IST
        const now = new Date();
        const istOffset = 5.5 * 60 * 60 * 1000;
        const todayIst = new Date(now.getTime() + istOffset).toISOString().split('T')[0];
        start = todayIst;
        end = todayIst;
      }

      let typesArray = [];
      if (types) {
        typesArray = types.split(',').map(t => t.trim());
      }

      const events = await calendarService.getCalendarEvents(userId, start, end, typesArray);

      return res.status(HTTP_STATUS.OK).json({
        success: true,
        data: events
      });
    } catch (error) {
      console.error('Calendar GET error:', error);
      const isValidationError = error.message.includes('required') || 
                                error.message.includes('Invalid') || 
                                error.message.includes('exceeds') ||
                                error.message.includes('before start');
                                
      if (isValidationError) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json({
          success: false,
          message: error.message
        });
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Failed to retrieve calendar events'
      });
    }
  }
}

module.exports = new CalendarController();
