/**
 * Student Life OS - Backup Service
 * Module 23: Data Backup, Import & Restore
 *
 * Implements backup creation, integrity verification, import previewing,
 * validation, duplicate detection, and atomic transaction restores.
 */

const crypto = require('crypto');
const backupRepository = require('../repositories/backupRepository');
const achievementService = require('./achievementService');

// In-memory idempotency cache (key -> { result, expiresAt })
const idempotencyCache = new Map();
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000; // 10 minutes

class BackupService {
  /**
   * Helper: Formats current date as IST YYYY-MM-DD
   */
  _getIstDateString() {
    const date = new Date();
    const istTime = date.getTime() + (5.5 * 60 * 60 * 1000);
    return new Date(istTime).toISOString().split('T')[0];
  }

  /**
   * Helper: Compute deterministic SHA-256 checksum of an object/string
   */
  _computeChecksum(content) {
    const str = typeof content === 'string' ? content : JSON.stringify(content);
    return crypto.createHash('sha256').update(str).digest('hex');
  }

  /**
   * Helper: Sanitize string to prevent CSV Formula Injection
   */
  _sanitizeCsvValue(val) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'number') return String(val);
    const str = String(val).trim();
    // Do NOT sanitize legitimate numeric values (including negative numbers and floats)
    if (/^[-+]?\d+(\.\d+)?$/.test(str)) {
      return str;
    }
    const dangerousChars = ['=', '+', '-', '@', '\t', '\r'];
    if (dangerousChars.some(char => str.startsWith(char))) {
      return `'${str}`; // Prefix with single quote to neutralize formula
    }
    return str;
  }

  /**
   * CREATE BACKUP: Generate a consistent, validated, user-scoped backup snapshot.
   */
  async createBackup(userId) {
    const rawData = await backupRepository.getUserFullData(userId);

    // Compute record counts
    const recordCounts = {
      subjects: rawData.subjects ? rawData.subjects.length : 0,
      study_sessions: rawData.study_sessions ? rawData.study_sessions.length : 0,
      coding_logs: rawData.coding_logs ? rawData.coding_logs.length : 0,
      habits: rawData.habits ? rawData.habits.length : 0,
      habit_logs: rawData.habit_logs ? rawData.habit_logs.length : 0,
      tasks: rawData.tasks ? rawData.tasks.length : 0,
      goals: rawData.goals ? rawData.goals.length : 0,
      goal_milestones: rawData.goal_milestones ? rawData.goal_milestones.length : 0,
      workouts: rawData.workouts ? rawData.workouts.length : 0,
      workout_exercises: rawData.workout_exercises ? rawData.workout_exercises.length : 0,
      meals: rawData.meals ? rawData.meals.length : 0,
      meal_items: rawData.meal_items ? rawData.meal_items.length : 0,
      daily_metrics: rawData.daily_metrics ? rawData.daily_metrics.length : 0,
      reminders: rawData.reminders ? rawData.reminders.length : 0,
      user_settings: rawData.user_settings ? 1 : 0
    };

    const supportedEntities = Object.keys(recordCounts);

    // Canonical payload structure (compatible with exportVersion 1.0 & backupVersion 1.0)
    const backupPayload = {
      application: 'Student Life OS',
      backupVersion: '1.0',
      exportVersion: '1.0',
      schemaVersion: '1.0',
      createdAt: new Date().toISOString(),
      timezone: 'Asia/Kolkata',
      supportedEntities,
      recordCounts,
      data: {
        profile: rawData.profile,
        subjects: rawData.subjects || [],
        study_sessions: rawData.study_sessions || [],
        coding_logs: rawData.coding_logs || [],
        habits: rawData.habits || [],
        habit_logs: rawData.habit_logs || [],
        tasks: rawData.tasks || [],
        goals: rawData.goals || [],
        goal_milestones: rawData.goal_milestones || [],
        workouts: rawData.workouts || [],
        workout_exercises: rawData.workout_exercises || [],
        meals: rawData.meals || [],
        meal_items: rawData.meal_items || [],
        daily_metrics: rawData.daily_metrics || [],
        reminders: rawData.reminders || [],
        user_settings: rawData.user_settings || null
      }
    };

    // Calculate integrity checksum of the data portion
    const checksum = this._computeChecksum(backupPayload.data);
    backupPayload.checksum = checksum;

    const backupCode = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
    const istDate = this._getIstDateString();
    const filename = `student-life-os-backup-${istDate}-${backupCode.slice(0, 8)}.json`;
    const serialized = JSON.stringify(backupPayload, null, 2);
    const fileSizeBytes = Buffer.byteLength(serialized, 'utf8');

    // Persist to user_backups table
    const snapshot = await backupRepository.createBackupSnapshot(userId, {
      backupCode,
      filename,
      fileSizeBytes,
      formatVersion: '1.0',
      checksum,
      recordCounts,
      backupData: serialized
    });

    return {
      snapshot,
      backupPayload,
      filename,
      serialized
    };
  }

  /**
   * Get user's backup history.
   */
  async getBackupHistory(userId) {
    return backupRepository.getBackupHistory(userId);
  }

  /**
   * Get backup file for download.
   */
  async getBackupDownload(userId, backupCode) {
    const backup = await backupRepository.getBackupByCode(userId, backupCode);
    if (!backup) return null;
    return backup;
  }

  /**
   * Delete a backup snapshot.
   */
  async deleteBackup(userId, backupCode) {
    return backupRepository.deleteBackupByCode(userId, backupCode);
  }

  /**
   * Parse CSV content into an array of objects.
   */
  _parseCsv(csvContent) {
    const lines = csvContent.split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length < 2) return [];

    // Parse header line
    const parseLine = (text) => {
      const result = [];
      let cur = '';
      let insideQuote = false;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === '"') {
          if (insideQuote && text[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            insideQuote = !insideQuote;
          }
        } else if (c === ',' && !insideQuote) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += c;
        }
      }
      result.push(cur.trim());
      return result;
    };

    // Clean BOM if present
    const headerLine = lines[0].replace(/^\uFEFF/, '');
    const headers = parseLine(headerLine);

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = parseLine(lines[i]);
      if (vals.length === 0 || (vals.length === 1 && !vals[0])) continue;
      const row = {};
      headers.forEach((h, idx) => {
        let val = vals[idx] !== undefined ? vals[idx] : '';
        // Remove formula neutralization prefix if present
        if (typeof val === 'string' && val.startsWith("'") && ['=', '+', '-', '@'].includes(val[1])) {
          val = val.slice(1);
        }
        row[h] = val;
      });
      rows.push(row);
    }
    return rows;
  }

  /**
   * Detect entity dataset from CSV headers
   */
  _inferCsvDataset(headers) {
    const h = headers.map(s => s.toLowerCase());
    if (h.includes('priority') || (h.includes('status') && h.includes('due_date'))) return 'tasks';
    if (h.includes('problems_solved') || h.includes('platform')) return 'coding_logs';
    if (h.includes('target_days_per_week') || (h.includes('frequency') && h.includes('title'))) return 'habits';
    if (h.includes('metric_source') || h.includes('target_value')) return 'goals';
    if (h.includes('workout_type') || (h.includes('duration_minutes') && h.includes('performed_at'))) return 'workouts';
    if (h.includes('meal_type') || h.includes('total_calories')) return 'meals';
    if (h.includes('metric_date') || (h.includes('weight_kg') && h.includes('step_count'))) return 'daily_metrics';
    if (h.includes('session_type') || (h.includes('start_time') && h.includes('duration_minutes'))) return 'study_sessions';
    if (h.includes('target_hours_per_week') || (h.includes('color_hex') && h.includes('code'))) return 'subjects';
    if (h.includes('reminder_type')) return 'reminders';
    return 'unknown';
  }

  /**
   * PREVIEW & VALIDATE IMPORT
   * Performs full structural and semantic validation, runs duplicate detection,
   * but does NOT write to the database.
   */
  async previewImport(userId, { fileContent, filename = '', formatHint = '' }) {
    if (!fileContent || typeof fileContent !== 'string') {
      throw new Error('No content provided for backup import');
    }

    // Size limit: 5MB
    const byteLength = Buffer.byteLength(fileContent, 'utf8');
    if (byteLength > 5 * 1024 * 1024) {
      throw new Error('File exceeds maximum allowed size of 5MB');
    }

    const errors = [];
    const warnings = [];
    let detectedFormat = 'json';
    let rawEntities = {};
    let schemaVersion = '1.0';
    let checksumStatus = 'none';

    const trimmed = fileContent.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      detectedFormat = 'json';
      try {
        const parsed = JSON.parse(trimmed);

        // Handle wrapper or direct format
        if (parsed.data && typeof parsed.data === 'object') {
          rawEntities = parsed.data;
          schemaVersion = parsed.schemaVersion || parsed.backupVersion || parsed.exportVersion || '1.0';

          // Default schema version if not specified
          if (parsed.application && parsed.application !== 'Student Life OS') {
            errors.push(`Unsupported application archive: "${parsed.application}". Expected "Student Life OS".`);
          }

          if (parsed.checksum) {
            const recomputed = this._computeChecksum(parsed.data);
            if (recomputed !== parsed.checksum) {
              checksumStatus = 'mismatch';
              warnings.push('Backup checksum mismatch: contents may have been edited or modified.');
            } else {
              checksumStatus = 'verified';
            }
          }
        } else {
          // Flat export format
          rawEntities = parsed;
          schemaVersion = parsed.exportVersion || parsed.schemaVersion || '1.0';
        }

        // Validate version
        if (parsed.backupVersion && !['1.0', '2.0'].includes(String(parsed.backupVersion))) {
          errors.push(`Unsupported backup version: ${parsed.backupVersion}. Supported versions: 1.0, 2.0.`);
        }
      } catch (e) {
        throw new Error(`Malformed JSON file: ${e.message}`);
      }
    } else {
      detectedFormat = 'csv';
      const rows = this._parseCsv(trimmed);
      if (rows.length === 0) {
        throw new Error('Empty CSV file or invalid CSV structure');
      }

      const headers = Object.keys(rows[0]);
      const dataset = formatHint || this._inferCsvDataset(headers);

      if (dataset === 'unknown') {
        errors.push(`Could not automatically detect entity dataset from CSV headers: [${headers.join(', ')}].`);
      } else {
        rawEntities[dataset] = rows;
      }
    }

    if (errors.length > 0) {
      return {
        isValid: false,
        format: detectedFormat,
        schemaVersion,
        checksumStatus,
        detectedEntities: Object.keys(rawEntities),
        totalRecords: 0,
        recordCounts: {},
        duplicatesCount: 0,
        duplicates: [],
        errors,
        warnings,
        entities: {}
      };
    }

    // Fetch existing user business keys for duplicate detection
    const existingKeys = await backupRepository.getUserExistingBusinessKeys(userId);

    const validatedEntities = {};
    const recordCounts = {};
    const duplicates = [];
    let totalRecords = 0;

    // Supported entities validator mapping
    const entityKeys = [
      'subjects',
      'study_sessions',
      'coding_logs',
      'habits',
      'habit_logs',
      'tasks',
      'goals',
      'goal_milestones',
      'workouts',
      'workout_exercises',
      'meals',
      'meal_items',
      'daily_metrics',
      'reminders',
      'user_settings'
    ];

    for (const key of entityKeys) {
      const items = rawEntities[key];
      if (!items) continue;

      if (key === 'user_settings') {
        if (typeof items === 'object') {
          validatedEntities.user_settings = items;
          recordCounts.user_settings = 1;
        }
        continue;
      }

      if (!Array.isArray(items)) continue;

      validatedEntities[key] = [];
      recordCounts[key] = items.length;
      totalRecords += items.length;

      for (let idx = 0; idx < items.length; idx++) {
        const item = { ...items[idx] };

        // Strip sensitive user credentials or cross-user identifiers
        delete item.user_id;
        delete item.password_hash;
        delete item.password;
        delete item.token;
        delete item.reset_token;
        delete item.session_id;
        delete item.email;
        delete item.role;
        delete item.is_admin;
        delete item.created_by_user_id;

        let isDuplicate = false;
        let dupReason = '';

        // Validation & Duplicate logic per domain
        if (key === 'tasks') {
          if (!item.title || !String(item.title).trim()) {
            errors.push(`Task #${idx + 1} is missing a required title.`);
          }
          const d = item.due_date ? new Date(item.due_date).toISOString().split('T')[0] : '';
          const sig = `${(item.title || '').toLowerCase().trim()}|${d}`;
          if (existingKeys.tasks.has(sig)) {
            isDuplicate = true;
            dupReason = `Task with title "${item.title}" and due date "${d}" already exists`;
          }
        } else if (key === 'study_sessions') {
          if (!item.start_time) {
            errors.push(`Study session #${idx + 1} is missing start_time.`);
          }
          const sig = item.start_time ? new Date(item.start_time).toISOString() : '';
          if (sig && existingKeys.study_sessions.has(sig)) {
            isDuplicate = true;
            dupReason = `Study session with start time ${sig} already exists`;
          }
        } else if (key === 'coding_logs') {
          if (!item.log_date || !item.platform) {
            errors.push(`Coding log #${idx + 1} is missing log_date or platform.`);
          }
          const d = item.log_date ? new Date(item.log_date).toISOString().split('T')[0] : '';
          const sig = `${d}|${(item.platform || '').toLowerCase().trim()}`;
          if (existingKeys.coding_logs.has(sig)) {
            isDuplicate = true;
            dupReason = `Coding log for ${item.platform} on ${d} already exists`;
          }
        } else if (key === 'habits') {
          if (!item.title || !String(item.title).trim()) {
            errors.push(`Habit #${idx + 1} is missing title.`);
          }
          const sig = (item.title || '').toLowerCase().trim();
          if (existingKeys.habits.has(sig)) {
            isDuplicate = true;
            dupReason = `Habit "${item.title}" already exists`;
          }
        } else if (key === 'goals') {
          if (!item.title || !String(item.title).trim()) {
            errors.push(`Goal #${idx + 1} is missing title.`);
          }
          const sig = (item.title || '').toLowerCase().trim();
          if (existingKeys.goals.has(sig)) {
            isDuplicate = true;
            dupReason = `Goal "${item.title}" already exists`;
          }
        } else if (key === 'workouts') {
          if (!item.title || !item.performed_at) {
            errors.push(`Workout #${idx + 1} is missing title or performed_at.`);
          }
          const d = item.performed_at ? new Date(item.performed_at).toISOString() : '';
          const sig = `${(item.title || '').toLowerCase().trim()}|${d}`;
          if (existingKeys.workouts.has(sig)) {
            isDuplicate = true;
            dupReason = `Workout "${item.title}" at ${d} already exists`;
          }
        } else if (key === 'meals') {
          if (!item.consumed_at) {
            errors.push(`Meal #${idx + 1} is missing consumed_at.`);
          }
          const d = item.consumed_at ? new Date(item.consumed_at).toISOString() : '';
          const sig = `${(item.meal_type || '').toLowerCase().trim()}|${d}`;
          if (existingKeys.meals.has(sig)) {
            isDuplicate = true;
            dupReason = `Meal (${item.meal_type}) consumed at ${d} already exists`;
          }
        } else if (key === 'daily_metrics') {
          if (!item.metric_date) {
            errors.push(`Daily metric #${idx + 1} is missing metric_date.`);
          }
          const d = item.metric_date ? new Date(item.metric_date).toISOString().split('T')[0] : '';
          if (existingKeys.daily_metrics.has(d)) {
            isDuplicate = true;
            dupReason = `Daily metric entry for date ${d} already exists`;
          }
        }

        if (isDuplicate) {
          item.__isDuplicate = true;
          duplicates.push({
            entity: key,
            title: item.title || item.name || item.metric_date || `${key} #${idx + 1}`,
            reason: dupReason
          });
        }

        validatedEntities[key].push(item);
      }
    }

    return {
      isValid: errors.length === 0,
      format: detectedFormat,
      schemaVersion,
      checksumStatus,
      detectedEntities: Object.keys(validatedEntities),
      totalRecords,
      recordCounts,
      duplicatesCount: duplicates.length,
      duplicates: duplicates.slice(0, 50), // Cap preview list
      errors,
      warnings,
      entities: validatedEntities
    };
  }

  /**
   * RESTORE / IMPORT BACKUP
   * Atomic transactional restore with idempotency and achievement reconciliation.
   */
  async restoreBackup(userId, { strategy = 'merge', payload, idempotencyKey = '' }) {
    if (!['merge', 'replace'].includes(strategy)) {
      throw new Error(`Invalid restore strategy "${strategy}". Must be "merge" or "replace".`);
    }

    const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const payloadHash = this._computeChecksum(payloadStr);

    const cacheKey = idempotencyKey ? `${userId}:${idempotencyKey}` : null;
    if (cacheKey) {
      const cached = idempotencyCache.get(cacheKey);
      if (cached) {
        if (cached.status === 'in_progress') {
          const err = new Error('A restore request with this idempotency key is currently in progress.');
          err.statusCode = 409;
          throw err;
        }
        if (cached.payloadHash && cached.payloadHash !== payloadHash) {
          const err = new Error('Idempotency key already used with a different payload.');
          err.statusCode = 409;
          throw err;
        }
        if (cached.expiresAt > Date.now()) {
          return cached.result;
        }
      }
      idempotencyCache.set(cacheKey, {
        status: 'in_progress',
        payloadHash,
        expiresAt: Date.now() + 60000 // 1 minute in-progress timeout
      });
    }

    try {
      let entitiesToImport = null;

      // If payload is a full raw JSON or string, preview & validate first
      if (typeof payload === 'string' || (payload && !payload.entities)) {
        const preview = await this.previewImport(userId, { fileContent: payloadStr });
        if (!preview.isValid) {
          throw new Error(`Cannot restore invalid backup: ${preview.errors.join('; ')}`);
        }
        entitiesToImport = preview.entities;
      } else if (payload && payload.entities) {
        entitiesToImport = payload.entities;
      } else {
        throw new Error('Missing backup entities payload');
      }

      // Execute atomic restore in transaction
      const result = await backupRepository.restoreDataInTransaction(userId, strategy, entitiesToImport);

      // Reconcile achievements, streaks, and derived analytics
      let reconciliationWarning = null;
      try {
        await achievementService.reconcileUserAchievements(userId);
      } catch (reconcileErr) {
        console.warn('Achievement reconciliation after restore warning:', reconcileErr.message);
        reconciliationWarning = reconcileErr.message;
      }

      const responseData = {
        success: true,
        strategy,
        importedCounts: result.importedCounts,
        skippedCounts: result.skippedCounts,
        reconciliationStatus: reconciliationWarning ? 'warning' : 'completed',
        reconciliationWarning: reconciliationWarning || undefined,
        message: strategy === 'replace'
          ? (reconciliationWarning
              ? 'Data successfully replaced with backup snapshot, but achievement re-synchronization encountered a warning.'
              : 'Data successfully replaced with backup snapshot.')
          : (reconciliationWarning
              ? 'Non-conflicting backup records successfully merged, but achievement re-synchronization encountered a warning.'
              : 'Non-conflicting backup records successfully merged.')
      };

      // Cache completed idempotency result
      if (cacheKey) {
        idempotencyCache.set(cacheKey, {
          status: 'completed',
          payloadHash,
          result: responseData,
          expiresAt: Date.now() + IDEMPOTENCY_TTL_MS
        });
      }

      return responseData;
    } catch (err) {
      // Clean up in_progress state so the request can be retried
      if (cacheKey) {
        const entry = idempotencyCache.get(cacheKey);
        if (entry && entry.status === 'in_progress') {
          idempotencyCache.delete(cacheKey);
        }
      }
      throw err;
    }
  }
}

module.exports = new BackupService();
