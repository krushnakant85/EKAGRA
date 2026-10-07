import { authService } from '../services/authService.js';
import { fitnessService } from '../services/fitnessService.js';

document.addEventListener('DOMContentLoaded', () => {
  // 1. Auth Guard
  if (!authService.isAuthenticated()) {
    window.location.href = 'login.html';
    return;
  }

  // Setup user header display & logout
  setupUserHeader();

  // State
  const state = {
    workouts: [],
    summary: null,
    exercisesCatalog: [],
    muscleGroups: [],
    filterType: 'all',
    editingWorkoutId: null,
    builderExercises: [] // Array of { exercise_id, name, primary_muscle, equipment, sets: [{ set_number, reps, weight_kg, rpe }] }
  };

  // DOM Elements - Metrics
  const workoutsWeekVal = document.getElementById('workoutsWeekVal');
  const workoutsMonthVal = document.getElementById('workoutsMonthVal');
  const totalDurationVal = document.getElementById('totalDurationVal');
  const totalSetsVal = document.getElementById('totalSetsVal');
  const totalVolumeVal = document.getElementById('totalVolumeVal');

  // DOM Elements - Grid & Controls
  const workoutsGrid = document.getElementById('workoutsGrid');
  const filterTabs = document.querySelectorAll('.filter-tab');
  const heroLogWorkoutBtn = document.getElementById('heroLogWorkoutBtn');
  const openLogWorkoutBtn = document.getElementById('openLogWorkoutBtn');
  const viewAnalyticsBtn = document.getElementById('viewAnalyticsBtn');

  // Workout Form & Modal
  const workoutModal = document.getElementById('workoutModal');
  const workoutModalTitle = document.getElementById('workoutModalTitle');
  const workoutForm = document.getElementById('workoutForm');
  const workoutTitleInput = document.getElementById('workoutTitleInput');
  const workoutTypeInput = document.getElementById('workoutTypeInput');
  const workoutPerformedAtInput = document.getElementById('workoutPerformedAtInput');
  const workoutDurationInput = document.getElementById('workoutDurationInput');
  const workoutCaloriesInput = document.getElementById('workoutCaloriesInput');
  const workoutDistanceInput = document.getElementById('workoutDistanceInput');
  const distanceGroup = document.getElementById('distanceGroup');
  const workoutNotesInput = document.getElementById('workoutNotesInput');
  const closeWorkoutModalBtn = document.getElementById('closeWorkoutModalBtn');
  const cancelWorkoutBtn = document.getElementById('cancelWorkoutBtn');

  // Builder Elements


  const builderExercisesList = document.getElementById('builderExercisesList');
  const liveVolumeDisplay = document.getElementById('liveVolumeDisplay');

  // Workout Detail Modal
  const detailModal = document.getElementById('detailModal');
  const detailTitle = document.getElementById('detailTitle');
  const detailMeta = document.getElementById('detailMeta');
  const detailContent = document.getElementById('detailContent');
  const closeDetailModalBtn = document.getElementById('closeDetailModalBtn');

  // Analytics Modal
  const analyticsModal = document.getElementById('analyticsModal');
  const analyticsTabs = document.querySelectorAll('.analytics-tab-btn');
  const analyticsTabContent = document.getElementById('analyticsTabContent');
  const closeAnalyticsModalBtn = document.getElementById('closeAnalyticsModalBtn');

  // Progress Modal
  const progressModal = document.getElementById('progressModal');
  const progressModalTitle = document.getElementById('progressModalTitle');
  const progressModalContent = document.getElementById('progressModalContent');
  const closeProgressModalBtn = document.getElementById('closeProgressModalBtn');

  const toastContainer = document.getElementById('toastContainer');

  // Helpers
  const formatDateTimeForInput = (d) => {
    const date = d instanceof Date ? d : new Date(d);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day}T${h}:${min}`;
  };

  function setupUserHeader() {
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => authService.logout());
    }

    const user = authService.getUser();
    const displayNameEl = document.getElementById('userDisplayName');
    const avatarBadgeEl = document.getElementById('userAvatarInitials');

    if (user && displayNameEl) {
      displayNameEl.textContent = user.full_name || user.email.split('@')[0];
    }
    if (user && avatarBadgeEl) {
      const name = user.full_name || user.email;
      const initials = name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
      avatarBadgeEl.textContent = initials || 'OS';
    }
  }

  function showToast(message, type = 'success') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        ${type === 'success'
          ? '<polyline points="20 6 9 17 4 12"/>'
          : '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'}
      </svg>
      <span>${escapeHtml(message)}</span>
    `;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ============================================================
  // LOAD DATA
  // ============================================================
  async function loadCatalog() {
    try {
      const [exercises, muscleGroups] = await Promise.all([
        fitnessService.getExercises(),
        fitnessService.getMuscleGroups()
      ]);
      state.exercisesCatalog = exercises || [];
      state.muscleGroups = muscleGroups || [];

      // Populate builder exercise select
      initExerciseDiscoveryWidget();
    } catch (err) {
      console.error('Error loading fitness catalog:', err);
    }
  }

  async function loadSummary() {
    try {
      const summary = await fitnessService.getSummary();
      state.summary = summary;
      if (workoutsWeekVal) workoutsWeekVal.textContent = summary.workouts_this_week || 0;
      if (workoutsMonthVal) workoutsMonthVal.textContent = summary.workouts_this_month || 0;
      if (totalDurationVal) totalDurationVal.textContent = `${summary.total_duration_minutes || 0}m`;
      if (totalSetsVal) totalSetsVal.textContent = summary.total_sets || 0;
      if (totalVolumeVal) totalVolumeVal.textContent = `${(summary.total_volume || 0).toLocaleString()} kg`;
    } catch (err) {
      console.error('Error loading fitness summary:', err);
    }
  }

  async function loadWorkouts() {
    try {
      const filters = {};
      if (state.filterType !== 'all') {
        filters.workout_type = state.filterType;
      }
      const result = await fitnessService.getWorkouts(filters);
      state.workouts = result.workouts || [];
      renderWorkouts();
    } catch (err) {
      console.error('Error loading workouts:', err);
      showToast(err.message || 'Failed to load workouts', 'error');
    }
  }

  // ============================================================
  // RENDER WORKOUTS
  // ============================================================
  function renderWorkouts() {
    if (!workoutsGrid) return;

    if (!state.workouts || state.workouts.length === 0) {
      workoutsGrid.innerHTML = `
        <div class="fitness-empty-state">
          <div class="empty-icon">🏋️‍♂️</div>
          <h3 class="empty-title">No Workouts Recorded</h3>
          <p class="empty-subtitle">Track your strength training, cardio runs, calisthenics, and sports to measure muscle progressive overload and volume.</p>
          <button id="emptyLogWorkoutBtn" class="btn btn-primary">
            <span>+ Log Your First Workout</span>
          </button>
        </div>
      `;
      const emptyBtn = document.getElementById('emptyLogWorkoutBtn');
      if (emptyBtn) emptyBtn.addEventListener('click', openCreateWorkoutModal);
      return;
    }

    workoutsGrid.innerHTML = state.workouts.map((w) => {
      const dateObj = new Date(w.performed_at);
      const dateFormatted = dateObj.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });

      return `
        <div class="workout-card" data-id="${w.id}">
          <div>
            <div class="workout-header-row">
              <span class="workout-type-pill ${w.workout_type}">${escapeHtml(w.workout_type)}</span>
              <span class="workout-date-badge">${dateFormatted}</span>
            </div>

            <h3 class="workout-title">${escapeHtml(w.title)}</h3>
            ${w.notes ? `<p class="workout-notes">${escapeHtml(w.notes)}</p>` : '<div style="margin-bottom:0.75rem;"></div>'}

            <div class="workout-stats-box">
              <div>
                <div class="stat-item-label">Duration</div>
                <div class="stat-item-value">${w.duration_minutes}m</div>
              </div>
              <div>
                <div class="stat-item-label">Exercises / Sets</div>
                <div class="stat-item-value">${w.exercise_count} / ${w.total_sets}</div>
              </div>
              <div>
                <div class="stat-item-label">${w.distance_km ? 'Distance' : 'Volume'}</div>
                <div class="stat-item-value">${w.distance_km ? `${w.distance_km} km` : `${(w.total_volume || 0).toLocaleString()} kg`}</div>
              </div>
            </div>
          </div>

          <div class="workout-actions-row">
            <button class="btn btn-secondary btn-sm view-workout-btn" data-id="${w.id}">
              <span>View Detail</span>
            </button>
            <div style="display:flex; gap:0.4rem;">
              <button class="btn btn-secondary btn-sm edit-workout-btn" data-id="${w.id}" title="Edit Workout">
                <span>Edit</span>
              </button>
              <button class="btn btn-secondary btn-sm delete-workout-btn" data-id="${w.id}" style="color:#f87171;" title="Delete Workout">
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    attachWorkoutCardEvents();
  }

  function attachWorkoutCardEvents() {
    // View detail
    document.querySelectorAll('.view-workout-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        openDetailModal(id);
      });
    });

    // Edit
    document.querySelectorAll('.edit-workout-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.dataset.id;
        await openEditWorkoutModal(id);
      });
    });

    // Delete
    document.querySelectorAll('.delete-workout-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.dataset.id;
        if (!confirm('Are you sure you want to delete this workout permanently?')) return;
        try {
          await fitnessService.deleteWorkout(id);
          showToast('Workout deleted successfully');
          await loadSummary();
          await loadWorkouts();
        } catch (err) {
          showToast(err.message || 'Failed to delete workout', 'error');
        }
      });
    });
  }

  // ============================================================
  // EXERCISE BUILDER LOGIC
  // ============================================================
  function renderBuilder() {
    if (!builderExercisesList) return;

    if (state.builderExercises.length === 0) {
      builderExercisesList.innerHTML = `
        <div style="text-align:center; padding:1.5rem; background:rgba(0,0,0,0.2); border-radius:var(--radius-md); color:var(--text-muted); font-size:0.85rem;">
          No exercises added yet. Select an exercise above and click "+ Add Exercise".
        </div>
      `;
      calculateLiveVolume();
      return;
    }

    builderExercisesList.innerHTML = state.builderExercises.map((item, exIdx) => {
      return `
        <div class="builder-exercise-card" data-index="${exIdx}">
          <div class="exercise-card-header">
            <div class="exercise-title-meta">
              <span class="exercise-name-badge">${escapeHtml(item.name)}</span>
              <span class="muscle-badge-pill">${escapeHtml(item.primary_muscle || 'General')}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm remove-exercise-btn" data-index="${exIdx}" style="color:#f87171; padding:0.2rem 0.5rem;">
              <span>Remove</span>
            </button>
          </div>


          ${item.progression_target ? "<div style='background:rgba(255,255,255,0.05); padding:0.5rem; margin-top:0.5rem; border-radius:4px; font-size:0.85rem; border-left:3px solid var(--accent-color);'>" +
             "<strong>Progression Target:</strong> " + item.progression_target.progression.action +
             (item.progression_target.target.weight_kg ? " | Weight: " + item.progression_target.target.weight_kg + "kg" : "") +
             (item.progression_target.target.reps_min ? " | Reps: " + item.progression_target.target.reps_min + "-" + item.progression_target.target.reps_max : "") +
             " <button type='button' class='btn btn-secondary btn-sm apply-progression-btn' data-index='" + exIdx + "' style='float:right; padding:2px 8px; font-size:0.75rem; margin-top:-2px;'>Use Suggestion</button>" +
          "</div>" : ""}
          <table class="sets-table">

            <thead>
              <tr>
                <th style="width: 50px;">Set</th>
                <th>Reps *</th>
                <th>Weight (kg)</th>
                <th>RPE (1-10)</th>
                <th style="width: 40px;"></th>
              </tr>
            </thead>
            <tbody>
              ${item.sets.map((s, setIdx) => `
                <tr>
                  <td><strong>${s.set_number || setIdx + 1}</strong></td>
                  <td>
                    <input type="number" min="0" class="set-input-small set-reps-input" data-ex="${exIdx}" data-set="${setIdx}" value="${s.reps}">
                  </td>
                  <td>
                    <input type="number" step="any" min="0" class="set-input-small set-weight-input" data-ex="${exIdx}" data-set="${setIdx}" value="${s.weight_kg}">
                  </td>
                  <td>
                    <input type="number" min="1" max="10" class="set-input-small set-rpe-input" data-ex="${exIdx}" data-set="${setIdx}" value="${s.rpe !== null ? s.rpe : ''}" placeholder="-">
                  </td>
                  <td>
                    <button type="button" class="btn btn-secondary btn-sm remove-set-btn" data-ex="${exIdx}" data-set="${setIdx}" style="padding:0.15rem 0.4rem; color:#f87171;">
                      &times;
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <button type="button" class="btn btn-secondary btn-sm add-set-btn" data-index="${exIdx}">
            <span>+ Add Set</span>
          </button>
        </div>
      `;
    }).join('');

    attachBuilderEvents();
    calculateLiveVolume();
  }

  function attachBuilderEvents() {
    // Add set
    document.querySelectorAll('.add-set-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const exIdx = Number(e.currentTarget.dataset.index);
        const exercise = state.builderExercises[exIdx];
        if (exercise) {
          const lastSet = exercise.sets[exercise.sets.length - 1];
          exercise.sets.push({
            set_number: exercise.sets.length + 1,
            reps: lastSet ? lastSet.reps : 10,
            weight_kg: lastSet ? lastSet.weight_kg : 0,
            rpe: null
          });
          renderBuilder();
        }
      });
    });

    // Remove set
    document.querySelectorAll('.remove-set-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const exIdx = Number(e.currentTarget.dataset.ex);
        const setIdx = Number(e.currentTarget.dataset.set);
        const exercise = state.builderExercises[exIdx];
        if (exercise) {
          exercise.sets.splice(setIdx, 1);
          // Renumber sets
          exercise.sets.forEach((s, i) => s.set_number = i + 1);
          renderBuilder();
        }
      });
    });

    // Remove exercise
    document.querySelectorAll('.remove-exercise-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const exIdx = Number(e.currentTarget.dataset.index);
        state.builderExercises.splice(exIdx, 1);
        renderBuilder();
      });
    });

    // Input changes
    document.querySelectorAll('.set-reps-input').forEach((input) => {
      input.addEventListener('input', (e) => {
        const exIdx = Number(e.target.dataset.ex);
        const setIdx = Number(e.target.dataset.set);
        state.builderExercises[exIdx].sets[setIdx].reps = Number(e.target.value) || 0;
        calculateLiveVolume();
      });
    });

    document.querySelectorAll('.set-weight-input').forEach((input) => {
      input.addEventListener('input', (e) => {
        const exIdx = Number(e.target.dataset.ex);
        const setIdx = Number(e.target.dataset.set);
        state.builderExercises[exIdx].sets[setIdx].weight_kg = Number(e.target.value) || 0;
        calculateLiveVolume();
      });
    });

    document.querySelectorAll('.set-rpe-input').forEach((input) => {
      input.addEventListener('input', (e) => {
        const exIdx = Number(e.target.dataset.ex);
        const setIdx = Number(e.target.dataset.set);
        const val = e.target.value.trim();
        state.builderExercises[exIdx].sets[setIdx].rpe = val ? Number(val) : null;
      });
    });
  }

  function calculateLiveVolume() {
    let totalVol = 0;
    let totalSets = 0;
    for (const ex of state.builderExercises) {
      for (const s of ex.sets) {
        totalSets++;
        totalVol += (Number(s.reps) || 0) * (Number(s.weight_kg) || 0);
      }
    }
    if (liveVolumeDisplay) {
      liveVolumeDisplay.textContent = `Total Sets: ${totalSets} | Live Training Volume: ${Math.round(totalVol).toLocaleString()} kg`;
    }
  }



  // Toggle distance field for cardio/sports
  if (workoutTypeInput) {
    workoutTypeInput.addEventListener('change', () => {
      const t = workoutTypeInput.value;
      if (t === 'cardio' || t === 'sports') {
        distanceGroup.style.display = 'block';
      } else {
        distanceGroup.style.display = 'none';
      }
    });
  }

  // ============================================================
  // WORKOUT MODAL (CREATE / EDIT)
  // ============================================================
  function openCreateWorkoutModal() {
    state.editingWorkoutId = null;
    state.builderExercises = [];
    workoutModalTitle.textContent = 'Log New Workout';
    workoutForm.reset();

    workoutPerformedAtInput.value = formatDateTimeForInput(new Date());
    workoutDurationInput.value = 45;
    workoutCaloriesInput.value = 250;
    workoutTypeInput.value = 'strength';
    distanceGroup.style.display = 'none';

    renderBuilder();
    workoutModal.classList.add('active');
  }

  async function openEditWorkoutModal(workoutId) {
    try {
      const detail = await fitnessService.getWorkout(workoutId);
      state.editingWorkoutId = workoutId;
      workoutModalTitle.textContent = 'Edit Workout';

      const w = detail.workout;
      workoutTitleInput.value = w.title;
      workoutTypeInput.value = w.workout_type;
      workoutPerformedAtInput.value = formatDateTimeForInput(w.performed_at);
      workoutDurationInput.value = w.duration_minutes;
      workoutCaloriesInput.value = w.calories_burned || 0;
      workoutDistanceInput.value = w.distance_km || '';
      workoutNotesInput.value = w.notes || '';

      if (w.workout_type === 'cardio' || w.workout_type === 'sports') {
        distanceGroup.style.display = 'block';
      } else {
        distanceGroup.style.display = 'none';
      }

      // Convert detail.exercises to builder format
      state.builderExercises = (detail.exercises || []).map(item => ({
        exercise_id: item.exercise.id,
        name: item.exercise.name,
        primary_muscle: item.primary_muscle?.name || 'General',
        equipment: item.exercise.equipment_type,
        sets: (item.sets || []).map(s => ({
          set_number: s.set_number,
          reps: s.reps,
          weight_kg: s.weight_kg,
          rpe: s.rpe
        }))
      }));

      renderBuilder();
      workoutModal.classList.add('active');
    } catch (err) {
      showToast(err.message || 'Failed to load workout for editing', 'error');
    }
  }

  function closeWorkoutModal() {
    workoutModal.classList.remove('active');
    state.editingWorkoutId = null;
    state.builderExercises = [];
  }

  if (heroLogWorkoutBtn) heroLogWorkoutBtn.addEventListener('click', openCreateWorkoutModal);
  if (openLogWorkoutBtn) openLogWorkoutBtn.addEventListener('click', openCreateWorkoutModal);
  if (closeWorkoutModalBtn) closeWorkoutModalBtn.addEventListener('click', closeWorkoutModal);
  if (cancelWorkoutBtn) cancelWorkoutBtn.addEventListener('click', closeWorkoutModal);

  // Submit Workout
  workoutForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const title = workoutTitleInput.value.trim();
    if (!title) {
      showToast('Please enter a workout title', 'error');
      return;
    }

    const duration = Number(workoutDurationInput.value);
    if (isNaN(duration) || duration < 0) {
      showToast('Please enter a valid non-negative duration', 'error');
      return;
    }

    const performedAt = workoutPerformedAtInput.value;
    if (!performedAt) {
      showToast('Please select a date and time', 'error');
      return;
    }

    const payload = {
      title,
      workout_type: workoutTypeInput.value,
      duration_minutes: duration,
      calories_burned: Number(workoutCaloriesInput.value) || 0,
      performed_at: performedAt,
      notes: workoutNotesInput.value.trim() || null,
      exercises: state.builderExercises.map(item => ({
        exercise_id: item.exercise_id,
        sets: item.sets.map(s => ({
          set_number: Number(s.set_number),
          reps: Number(s.reps) || 0,
          weight_kg: Number(s.weight_kg) || 0,
          rpe: s.rpe ? Number(s.rpe) : null
        }))
      }))
    };

    if (workoutDistanceInput.value !== '') {
      payload.distance_km = Number(workoutDistanceInput.value);
    }

    try {
      if (state.editingWorkoutId) {
        await fitnessService.updateWorkout(state.editingWorkoutId, payload);
        showToast('Workout updated successfully! 💪');
      } else {
        await fitnessService.createWorkout(payload);
        showToast('Workout logged successfully! 💪');
      }

      closeWorkoutModal();
      await loadSummary();
      await loadWorkouts();
    } catch (err) {
      showToast(err.message || 'Failed to save workout', 'error');
    }
  });

  // ============================================================
  // WORKOUT DETAIL MODAL
  // ============================================================
  async function openDetailModal(workoutId) {
    try {
      detailContent.innerHTML = '<div style="text-align:center; padding:2rem; color:var(--text-muted);">Loading workout details...</div>';
      detailModal.classList.add('active');

      const detail = await fitnessService.getWorkout(workoutId);
      const w = detail.workout;
      const dateStr = new Date(w.performed_at).toLocaleDateString(undefined, {
        weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });

      detailTitle.textContent = w.title;
      detailMeta.innerHTML = `
        <span class="workout-type-pill ${w.workout_type}">${escapeHtml(w.workout_type)}</span>
        <span>•</span>
        <span>${dateStr}</span>
        <span>•</span>
        <span>${w.duration_minutes} mins</span>
        ${w.calories_burned ? `<span>• ${w.calories_burned} kcal</span>` : ''}
        ${w.distance_km ? `<span>• ${w.distance_km} km</span>` : ''}
      `;

      if (!detail.exercises || detail.exercises.length === 0) {
        detailContent.innerHTML = `
          <div style="text-align:center; padding:2rem; color:var(--text-muted);">
            No exercises or sets logged for this session.
          </div>
        `;
        return;
      }

      detailContent.innerHTML = `
        <div class="workout-stats-box" style="margin-bottom:1.5rem;">
          <div><div class="stat-item-label">Total Exercises</div><div class="stat-item-value">${detail.summary?.total_exercises || 0}</div></div>
          <div><div class="stat-item-label">Total Sets / Reps</div><div class="stat-item-value">${detail.summary?.total_sets || 0} / ${detail.summary?.total_reps || 0}</div></div>
          <div><div class="stat-item-label">Total Volume</div><div class="stat-item-value">${(detail.summary?.total_volume || 0).toLocaleString()} kg</div></div>
        </div>

        ${detail.exercises.map(item => `
          <div class="builder-exercise-card" style="margin-bottom:1rem;">
            <div class="exercise-card-header">
              <div class="exercise-title-meta">
                <span class="exercise-name-badge">${escapeHtml(item.exercise.name)}</span>
                <span class="muscle-badge-pill">${escapeHtml(item.primary_muscle?.name || 'General')}</span>
                ${item.secondary_muscle ? `<span class="muscle-badge-pill" style="background:rgba(255,255,255,0.06); color:var(--text-muted);">${escapeHtml(item.secondary_muscle.name)}</span>` : ''}
              </div>
              <div style="display:flex; align-items:center; gap:0.5rem;">
                <span style="font-size:0.8rem; color:var(--text-muted);">Vol: ${(item.total_volume || 0).toLocaleString()} kg</span>
                <button class="btn btn-secondary btn-sm view-progress-btn" data-exercise-id="${item.exercise.id}" data-exercise-name="${escapeHtml(item.exercise.name)}" title="View Progress" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right: 4px;">
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                  </svg>
                  <span>Progress</span>
                </button>
              </div>
            </div>


          ${item.progression_target ? "<div style='background:rgba(255,255,255,0.05); padding:0.5rem; margin-top:0.5rem; border-radius:4px; font-size:0.85rem; border-left:3px solid var(--accent-color);'>" +
             "<strong>Progression Target:</strong> " + item.progression_target.progression.action +
             (item.progression_target.target.weight_kg ? " | Weight: " + item.progression_target.target.weight_kg + "kg" : "") +
             (item.progression_target.target.reps_min ? " | Reps: " + item.progression_target.target.reps_min + "-" + item.progression_target.target.reps_max : "") +
             " <button type='button' class='btn btn-secondary btn-sm apply-progression-btn' data-index='" + exIdx + "' style='float:right; padding:2px 8px; font-size:0.75rem; margin-top:-2px;'>Use Suggestion</button>" +
          "</div>" : ""}
          <table class="sets-table">

              <thead>
                <tr>
                  <th>Set</th>
                  <th>Reps</th>
                  <th>Weight</th>
                  <th>RPE</th>
                  <th>Set Volume</th>
                </tr>
              </thead>
              <tbody>
                ${item.sets.map(s => `
                  <tr>
                    <td><strong>Set ${s.set_number}</strong></td>
                    <td>${s.reps} reps</td>
                    <td>${s.weight_kg} kg</td>
                    <td>${s.rpe ? s.rpe : '-'}</td>
                    <td>${s.volume.toLocaleString()} kg</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `).join('')}
      `;
    } catch (err) {
      detailContent.innerHTML = `<div style="color:#ef4444; padding:1rem;">Failed to load detail: ${escapeHtml(err.message)}</div>`;
    }
  }

  if (closeDetailModalBtn) closeDetailModalBtn.addEventListener('click', () => detailModal.classList.remove('active'));

  // ============================================================
  // EXERCISE PROGRESS MODAL
  // ============================================================
  async function openProgressModal(exerciseId, exerciseName) {
    try {
      if (progressModalTitle) progressModalTitle.textContent = `${exerciseName} - Progress`;
      if (progressModalContent) progressModalContent.innerHTML = '<div style="text-align:center; padding:2rem; color:var(--text-muted);">Loading progress...</div>';
      if (progressModal) progressModal.classList.add('active');

      const data = await fitnessService.getExerciseProgression(exerciseId);

      const records = data.records || {};
      const history = data.history || [];


      let progressionHtml = '';
      try {
        const nextRes = await window.api.get('/api/fitness/exercises/' + exerciseId + '/next-target');
        if (nextRes.data && nextRes.data.has_history) {
           const prog = nextRes.data;
           let statusColor = 'var(--text-muted)';
           if (prog.progression.status === 'progress') statusColor = 'var(--success-color)';
           if (prog.progression.status === 'review') statusColor = 'var(--warning-color)';

           progressionHtml = `
             <div style="background:rgba(255,255,255,0.05); padding:1rem; margin-bottom:1.5rem; border-radius:var(--radius-md); border-left:4px solid ${statusColor};">
               <div style="font-weight:600; margin-bottom:0.25rem;">Suggested Next Target: ${prog.progression.action}</div>
               <div style="font-size:0.9rem; color:var(--text-muted); margin-bottom:0.5rem;">${prog.progression.reason}</div>
               <div style="display:flex; gap:1rem; font-size:0.9rem;">
                 ${prog.target.weight_kg ? `<div><strong>Weight:</strong> ${prog.target.weight_kg} kg</div>` : ''}
                 ${prog.target.reps_min ? `<div><strong>Reps:</strong> ${prog.target.reps_min} - ${prog.target.reps_max}</div>` : ''}
               </div>
             </div>
           `;
        }
      } catch (e) {
        console.error('Failed to get next target', e);
      }

      let html = progressionHtml + `
        <div class="workout-stats-box" style="margin-bottom:1.5rem;">

          <div>
            <div class="stat-item-label">All-Time Max Weight</div>
            <div class="stat-item-value" style="color:#818cf8;">${records.max_weight || 0} kg</div>
          </div>
          <div>
            <div class="stat-item-label">Best Est. 1RM</div>
            <div class="stat-item-value" style="color:#34d399;">${records.max_estimated_1rm || 0} kg</div>
          </div>
          <div>
            <div class="stat-item-label">Max Set Volume</div>
            <div class="stat-item-value" style="color:#a78bfa;">${(records.max_set_volume || 0).toLocaleString()} kg</div>
          </div>
          <div>
            <div class="stat-item-label">Max Session Vol</div>
            <div class="stat-item-value">${(records.max_workout_volume || 0).toLocaleString()} kg</div>
          </div>
        </div>
      `;

      if (history.length === 0) {
        html += '<div style="text-align:center; padding:2rem; color:var(--text-muted);">No sessions recorded for this exercise yet.</div>';
      } else {
        html += `
          <h4 style="margin-bottom:1rem; font-size:1rem; border-bottom:1px solid var(--border-light); padding-bottom:0.5rem;">History</h4>
          <table class="sets-table" style="font-size: 0.9rem;">
            <thead>
              <tr>
                <th>Date</th>
                <th>Sets</th>
                <th>Best Set</th>
                <th>Est. 1RM</th>
                <th>Session Vol</th>
              </tr>
            </thead>
            <tbody>
              ${history.map(h => `
                <tr>
                  <td><strong>${h.date}</strong></td>
                  <td>${h.set_count} sets</td>
                  <td>${h.weight > 0 ? `${h.weight} kg x ${h.reps || 1}` : '-'}</td>
                  <td>${h.estimated_1rm > 0 ? `${h.estimated_1rm} kg` : '-'}</td>
                  <td>${(h.total_volume || 0).toLocaleString()} kg</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;
      }

      if (progressModalContent) progressModalContent.innerHTML = html;
    } catch (err) {
      showToast(err.message || 'Failed to load progress', 'error');
      if (progressModal) progressModal.classList.remove('active');
    }
  }

  // ============================================================
  // ANALYTICS MODAL
  // ============================================================
  function openAnalyticsModal() {
    analyticsModal.classList.add('active');
    loadAnalyticsTab('muscle');
  }

  async function loadAnalyticsTab(tabName) {
    if (!analyticsTabContent) return;
    analyticsTabContent.innerHTML = '<div style="text-align:center; padding:2rem; color:var(--text-muted);">Loading factual analytics...</div>';

    try {
      if (tabName === 'muscle') {
        const data = await fitnessService.getMuscleGroupAnalytics('30d');
        const dist = data.distribution || [];

        if (dist.length === 0) {
          analyticsTabContent.innerHTML = '<div style="text-align:center; padding:2rem; color:var(--text-muted);">No muscle group training data logged yet.</div>';
          return;
        }

        analyticsTabContent.innerHTML = `
          <div style="font-size:0.85rem; color:var(--text-muted); margin-bottom:1rem;">
            Distribution across ${data.total_primary_sets} total primary sets (Last 30 Days):
          </div>
          ${dist.map(m => `
            <div class="muscle-dist-bar-row">
              <span style="width: 140px; font-weight:500;">${escapeHtml(m.muscle_group_name)}</span>
              <div class="muscle-dist-progress">
                <div class="muscle-dist-fill" style="width: ${m.percentage}%;"></div>
              </div>
              <span style="width: 80px; text-align:right; font-weight:600;">${m.primary_sets} sets (${m.percentage}%)</span>
            </div>
          `).join('')}
        `;
      } else if (tabName === 'prs') {
        const data = await fitnessService.getPersonalRecords();
        const records = data.records || [];

        if (records.length === 0) {
          analyticsTabContent.innerHTML = '<div style="text-align:center; padding:2rem; color:var(--text-muted);">No personal records recorded yet. Log weighted sets to track PRs!</div>';
          return;
        }

        analyticsTabContent.innerHTML = `
          <div style="max-height: 50vh; overflow-y: auto;">
            ${records.map(r => `
              <div class="pr-card">
                <div>
                  <h4 style="font-weight:600; font-size:0.95rem; margin-bottom:0.2rem;">${escapeHtml(r.exercise_name)}</h4>
                  <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(r.primary_muscle)} • ${r.lifetime_sets} lifetime sets</div>
                </div>
                <div style="text-align:right;">
                  <div style="font-weight:700; font-size:1.1rem; color:#818cf8;">${r.highest_weight} kg</div>
                  <div style="font-size:0.75rem; color:var(--text-muted);">Est. 1RM: ${r.estimated_1RM} kg</div>
                </div>
              </div>
            `).join('')}
          </div>
        `;
      } else if (tabName === 'trends') {
        const data = await fitnessService.getTrends('30d');
        const trends = data.trends || [];

        const totalWorkoutsInPeriod = trends.reduce((acc, t) => acc + t.workouts, 0);
        const totalVolInPeriod = trends.reduce((acc, t) => acc + t.volume, 0);

        analyticsTabContent.innerHTML = `
          <div style="display:flex; justify-content:space-between; margin-bottom:1.25rem; font-size:0.9rem;">
            <span>Period Workouts: <strong>${totalWorkoutsInPeriod}</strong></span>
            <span>Total Volume: <strong>${totalVolInPeriod.toLocaleString()} kg</strong></span>
          </div>

          <div style="max-height: 45vh; overflow-y: auto;">

          ${item.progression_target ? "<div style='background:rgba(255,255,255,0.05); padding:0.5rem; margin-top:0.5rem; border-radius:4px; font-size:0.85rem; border-left:3px solid var(--accent-color);'>" +
             "<strong>Progression Target:</strong> " + item.progression_target.progression.action +
             (item.progression_target.target.weight_kg ? " | Weight: " + item.progression_target.target.weight_kg + "kg" : "") +
             (item.progression_target.target.reps_min ? " | Reps: " + item.progression_target.target.reps_min + "-" + item.progression_target.target.reps_max : "") +
             " <button type='button' class='btn btn-secondary btn-sm apply-progression-btn' data-index='" + exIdx + "' style='float:right; padding:2px 8px; font-size:0.75rem; margin-top:-2px;'>Use Suggestion</button>" +
          "</div>" : ""}
          <table class="sets-table">

              <thead>
                <tr>
                  <th>Date</th>
                  <th>Workouts</th>
                  <th>Duration</th>
                  <th>Sets</th>
                  <th>Volume</th>
                </tr>
              </thead>
              <tbody>
                ${trends.slice(-14).reverse().map(t => `
                  <tr>
                    <td>${t.date}</td>
                    <td>${t.workouts > 0 ? `<strong style="color:#34d399;">${t.workouts}</strong>` : '0'}</td>
                    <td>${t.duration_minutes}m</td>
                    <td>${t.sets}</td>
                    <td>${t.volume.toLocaleString()} kg</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
      }
    } catch (err) {
      analyticsTabContent.innerHTML = `<div style="color:#ef4444; padding:1rem;">Failed to load analytics: ${escapeHtml(err.message)}</div>`;
    }
  }

  analyticsTabs.forEach((tab) => {
    tab.addEventListener('click', (e) => {
      analyticsTabs.forEach(t => t.classList.remove('active'));
      e.currentTarget.classList.add('active');
      loadAnalyticsTab(e.currentTarget.dataset.tab);
    });
  });

  if (viewAnalyticsBtn) viewAnalyticsBtn.addEventListener('click', () => window.location.href = '/fitness-analytics');
  if (closeAnalyticsModalBtn) closeAnalyticsModalBtn.addEventListener('click', () => analyticsModal.classList.remove('active'));

  // ============================================================
  // FILTERS
  // ============================================================
  filterTabs.forEach((tab) => {
    tab.addEventListener('click', (e) => {
      filterTabs.forEach(t => t.classList.remove('active'));
      e.currentTarget.classList.add('active');
      state.filterType = e.currentTarget.dataset.type;
      loadWorkouts();
    });
  });

  // Modal Backdrop Click & Escape
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeWorkoutModal();
      if (detailModal) detailModal.classList.remove('active');
      if (analyticsModal) analyticsModal.classList.remove('active');
    }
  });

  [workoutModal, detailModal, analyticsModal].forEach((m) => {
    if (m) {
      m.addEventListener('click', (e) => {
        if (e.target === m) {
          m.classList.remove('active');
          if (m === workoutModal) state.editingWorkoutId = null;
        }
      });
    }
  });

  // ============================================================
  // EXERCISE DISCOVERY WIDGET
  // ============================================================

  window.addExerciseToBuilder = (selectedId) => {
    if (!selectedId) return;
    const exercise = state.exercisesCatalog.find(e => String(e.id) === String(selectedId));
    if (!exercise) return;
    state.builderExercises.push({
      exercise_id: exercise.id,
      name: exercise.name,
      primary_muscle: exercise.primary_muscle?.name || 'General',
      equipment_type: exercise.equipment_type,
      sets: [
        { set_number: 1, reps: 10, weight_kg: 0, rpe: null }
      ]
    });
    renderBuilder();
    showToast(`Added ${exercise.name} to workout`);
  };

  window.loadDraftWorkout = (draft) => {
    document.getElementById('workoutModalTitle').textContent = 'Log New Workout - ' + draft.title;
    document.getElementById('workoutId').value = '';
    document.getElementById('workoutTitle').value = draft.title;
    document.getElementById('workoutType').value = draft.workout_type;

    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    document.getElementById('workoutPerformedAt').value = now.toISOString().slice(0, 16);
    document.getElementById('workoutNotes').value = '';

    state.builderExercises = draft.exercises;
    renderBuilder();

    if (window.fetchProgressionTargetsForBuilder) {
      window.fetchProgressionTargetsForBuilder();
    }

    document.getElementById('workoutModal').classList.add('active');
  };


  const widgetState = {
    activeMuscleGroup: null,
    activeSubGroup: null,
    searchQuery: '',
    uiGroups: [
      { id: 'chest', label: 'Chest', keywords: ['chest'] },
      { id: 'back', label: 'Back', keywords: ['lat', 'trap', 'rhomboid', 'lower back'] },
      { id: 'shoulders', label: 'Shoulders', keywords: ['delt'] },
      { id: 'biceps', label: 'Biceps', keywords: ['bicep'] },
      { id: 'triceps', label: 'Triceps', keywords: ['tricep'] },
      { id: 'forearms', label: 'Forearms', keywords: ['forearm', 'grip'] },
      { id: 'quads', label: 'Quads', keywords: ['quad'] },
      { id: 'hamstrings', label: 'Hamstrings', keywords: ['hamstring'] },
      { id: 'glutes', label: 'Glutes', keywords: ['glute'] },
      { id: 'calves', label: 'Calves', keywords: ['calves', 'calf'] },
      { id: 'abs', label: 'Abs / Core', keywords: ['core', 'abdominis'] },
      { id: 'obliques', label: 'Obliques', keywords: ['oblique'] },
      { id: 'fullbody', label: 'Full Body', keywords: ['full body'] }
    ]
  };

  function initExerciseDiscoveryWidget() {
    const searchInput = document.getElementById('exerciseSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        widgetState.searchQuery = e.target.value.toLowerCase();
        renderExerciseResults();
      });
    }

    renderPrimaryGroups();
    renderExerciseResults();
  }

  function renderPrimaryGroups() {
    const grid = document.getElementById('primaryMuscleGroupGrid');
    if (!grid) return;
    grid.innerHTML = widgetState.uiGroups.map(g =>
      `<button type="button" class="muscle-chip ${widgetState.activeMuscleGroup === g.id ? 'active' : ''}" data-id="${g.id}">${g.label}</button>`
    ).join('');

    grid.querySelectorAll('.muscle-chip').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.target.dataset.id;
        if (widgetState.activeMuscleGroup === id) {
          widgetState.activeMuscleGroup = null;
          widgetState.activeSubGroup = null;
        } else {
          widgetState.activeMuscleGroup = id;
          widgetState.activeSubGroup = null;
        }
        renderPrimaryGroups();
        renderSubGroups();
        renderExerciseResults();
      });
    });
  }

  function renderSubGroups() {
    const grid = document.getElementById('secondaryMuscleGroupGrid');
    if (!grid) return;

    if (!widgetState.activeMuscleGroup) {
      grid.style.display = 'none';
      return;
    }

    const groupDef = widgetState.uiGroups.find(g => g.id === widgetState.activeMuscleGroup);
    const subGroups = state.muscleGroups.filter(mg =>
      groupDef.keywords.some(kw => mg.name.toLowerCase().includes(kw))
    );

    if (subGroups.length <= 1) {
      grid.style.display = 'none';
      return;
    }

    grid.style.display = 'flex';
    grid.innerHTML = `<button type="button" class="muscle-chip ${!widgetState.activeSubGroup ? 'active' : ''}" data-id="all">All ${groupDef.label}</button>` +
      subGroups.map(sg =>
        `<button type="button" class="muscle-chip ${widgetState.activeSubGroup === sg.id ? 'active' : ''}" data-id="${sg.id}">${sg.name}</button>`
      ).join('');

    grid.querySelectorAll('.muscle-chip').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.target.dataset.id;
        widgetState.activeSubGroup = id === 'all' ? null : Number(id);
        renderSubGroups();
        renderExerciseResults();
      });
    });
  }

  function renderExerciseResults() {
    const list = document.getElementById('exerciseResultsList');
    if (!list) return;

    let filtered = state.exercisesCatalog || [];

    if (widgetState.activeMuscleGroup) {
      const groupDef = widgetState.uiGroups.find(g => g.id === widgetState.activeMuscleGroup);
      const validMuscleGroupIds = state.muscleGroups
        .filter(mg => groupDef.keywords.some(kw => mg.name.toLowerCase().includes(kw)))
        .map(mg => mg.id);

      filtered = filtered.filter(ex =>
        validMuscleGroupIds.includes(ex.primary_muscle?.id) ||
        validMuscleGroupIds.includes(ex.secondary_muscle?.id)
      );
    }

    if (widgetState.activeSubGroup) {
      filtered = filtered.filter(ex =>
        ex.primary_muscle?.id === widgetState.activeSubGroup ||
        ex.secondary_muscle?.id === widgetState.activeSubGroup
      );
    }

    if (widgetState.searchQuery) {
      const q = widgetState.searchQuery;
      filtered = filtered.filter(ex =>
        ex.name.toLowerCase().includes(q) ||
        (ex.equipment_type && ex.equipment_type.toLowerCase().includes(q)) ||
        (ex.primary_muscle?.name && ex.primary_muscle.name.toLowerCase().includes(q))
      );
    }

    filtered.sort((a, b) => a.name.localeCompare(b.name));

    if (filtered.length === 0) {
      list.innerHTML = `<div style="padding: 1rem; text-align: center; color: var(--text-muted); font-size: 0.9rem;">No exercises found matching criteria.</div>`;
      return;
    }

    list.innerHTML = filtered.map(ex => `
      <div class="exercise-result-item">
        <div class="exercise-result-info">
          <span class="exercise-result-name">${escapeHtml(ex.name)}</span>
          <span class="exercise-result-meta">${escapeHtml(ex.primary_muscle?.name || 'General')} &bull; ${escapeHtml(ex.equipment_type || 'other')}</span>
        </div>
        <button type="button" class="exercise-add-btn" onclick="window.addExerciseToBuilder(${ex.id})" title="Add to workout">+</button>
      </div>
    `).join('');
  }

  // Initial Boot
  loadCatalog();
  loadSummary();
  loadWorkouts();
});
