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
  const builderExerciseSelect = document.getElementById('builderExerciseSelect');
  const addExerciseToBuilderBtn = document.getElementById('addExerciseToBuilderBtn');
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
      if (builderExerciseSelect) {
        builderExerciseSelect.innerHTML = '<option value="">Select an Exercise to Add...</option>' +
          state.exercisesCatalog.map(e => `
            <option value="${e.id}" data-name="${escapeHtml(e.name)}" data-muscle="${escapeHtml(e.primary_muscle?.name || '')}" data-equip="${escapeHtml(e.equipment_type)}">
              ${escapeHtml(e.name)} — ${escapeHtml(e.primary_muscle?.name || 'General')} (${escapeHtml(e.equipment_type)})
            </option>
          `).join('');
      }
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

  if (addExerciseToBuilderBtn) {
    addExerciseToBuilderBtn.addEventListener('click', () => {
      const selectedId = builderExerciseSelect.value;
      if (!selectedId) {
        showToast('Please select an exercise to add', 'error');
        return;
      }

      const exercise = state.exercisesCatalog.find(e => String(e.id) === String(selectedId));
      if (!exercise) return;

      state.builderExercises.push({
        exercise_id: exercise.id,
        name: exercise.name,
        primary_muscle: exercise.primary_muscle?.name || 'General',
        equipment: exercise.equipment_type,
        sets: [
          { set_number: 1, reps: 10, weight_kg: 0, rpe: null },
          { set_number: 2, reps: 10, weight_kg: 0, rpe: null },
          { set_number: 3, reps: 10, weight_kg: 0, rpe: null }
        ]
      });

      builderExerciseSelect.value = '';
      renderBuilder();
    });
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
              <span style="font-size:0.8rem; color:var(--text-muted);">Vol: ${(item.total_volume || 0).toLocaleString()} kg</span>
            </div>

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

  if (viewAnalyticsBtn) viewAnalyticsBtn.addEventListener('click', openAnalyticsModal);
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

  // Initial Boot
  loadCatalog();
  loadSummary();
  loadWorkouts();
});
