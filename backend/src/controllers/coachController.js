/**
 * EKAGRA - AI Coach Controller
 * Module 26: DHRUV AI Coach
 *
 * Authenticated endpoints for personal AI Coach chat interactions and status checks.
 * Supports both standard JSON responses and SSE streaming with client abort handling.
 */

const coachService = require('../services/coachService');
const { sendSuccess, sendError } = require('../utils/response.util');
const { HTTP_STATUS } = require('../config/constants');

class CoachController {
  /**
   * POST /api/coach/chat
   * Interactive coaching chat session grounded in authenticated student metrics.
   * Supports ?stream=true for SSE streaming.
   */
  async chat(req, res) {
    // Identity MUST be derived exclusively from verified JWT middleware
    const userId = req.user.id;
    const { message, history, focus, domain, stream: bodyStream } = req.body || {};
    const effectiveFocus = focus || domain || 'all';

    const wantsStream =
      req.query.stream === 'true' ||
      bodyStream === true ||
      Boolean(req.headers.accept && req.headers.accept.includes('text/event-stream'));

    if (!wantsStream) {
      try {
        const result = await coachService.chat(userId, message, history, effectiveFocus);
        return sendSuccess(res, result, 'AI Coach response generated successfully', HTTP_STATUS.OK);
      } catch (err) {
        const statusCode = err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
        const errorPayload = err.code ? { code: err.code } : null;

        return sendError(
          res,
          err.message || 'An error occurred while generating the AI Coach response',
          statusCode,
          errorPayload
        );
      }
    }

    // Streaming path (SSE)
    let headersSent = false;
    const abortController = new AbortController();

    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      // Validate input before initiating SSE headers
      coachService.validateInput(message, effectiveFocus);

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }
      headersSent = true;

      const result = await coachService.chatStream(
        userId,
        message,
        history,
        effectiveFocus,
        (token) => {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ token })}\n\n`);
          }
        },
        abortController.signal
      );

      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ done: true, ...result })}\n\n`);
        res.end();
      }
    } catch (err) {
      if (headersSent) {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify({ error: err.message, code: err.code || 'AI_COACH_ERROR' })}\n\n`);
          res.end();
        }
      } else {
        const statusCode = err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
        const errorPayload = err.code ? { code: err.code } : null;

        return sendError(
          res,
          err.message || 'An error occurred while generating the AI Coach response',
          statusCode,
          errorPayload
        );
      }
    }
  }

  /**
   * GET /api/coach/status
   * Safe capabilities and configuration status endpoint
   */
  async getStatus(req, res) {
    try {
      const status = coachService.getStatus();
      return sendSuccess(res, status, 'AI Coach status retrieved successfully', HTTP_STATUS.OK);
    } catch (err) {
      return sendError(
        res,
        'Failed to retrieve AI Coach status',
        HTTP_STATUS.INTERNAL_SERVER_ERROR
      );
    }
  }
}

module.exports = new CoachController();
