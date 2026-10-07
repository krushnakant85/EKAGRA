document.addEventListener('DOMContentLoaded', () => {
  const templatesGrid = document.getElementById('templatesGrid');
  const createTemplateBtn = document.getElementById('createTemplateBtn');
  const templateModal = document.getElementById('templateModal');
  const closeTemplateModalBtn = document.getElementById('closeTemplateModalBtn');
  const cancelTemplateBtn = document.getElementById('cancelTemplateBtn');
  const templateForm = document.getElementById('templateForm');
  const addTemplateExerciseBtn = document.getElementById('addTemplateExerciseBtn');
  const templateExercisesList = document.getElementById('templateExercisesList');
  const templateEmptyExercisesMsg = document.getElementById('templateEmptyExercisesMsg');

  let templates = [];
  let currentTemplateExercises = [];

  // ==========================================================
  // FETCH & RENDER TEMPLATES
  // ==========================================================
  async function loadTemplates() {
    try {
      const res = await window.api.get('/api/fitness/templates');
      templates = res.data || [];
      renderTemplates();
    } catch (err) {
      console.error('Failed to load templates:', err);
    }
  }

  function renderTemplates() {
    if (!templates || templates.length === 0) {
      templatesGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3>No workout templates yet</h3>
          <p>Create a template to plan your workouts ahead of time.</p>
        </div>
      `;
      return;
    }

    templatesGrid.innerHTML = templates.map(t => `
      <div class="card p-4" style="display: flex; flex-direction: column; gap: 1rem;">
        <div>
          <h3 style="margin: 0;">${window.escapeHtml(t.title)}</h3>
          <span class="badge badge-indigo" style="font-size: 0.7rem; margin-top: 0.5rem; display: inline-block;">${window.escapeHtml(t.workout_type)}</span>
          <p style="margin: 0.5rem 0 0 0; color: var(--text-secondary); font-size: 0.9rem;">${window.escapeHtml(t.description || 'No description')}</p>
        </div>
        <div style="margin-top: auto; display: flex; gap: 0.5rem;">
          <button class="btn btn-primary btn-sm" style="flex: 1;" onclick="window.startWorkoutFromTemplate(${t.id})">Start Workout</button>
          <button class="btn btn-secondary btn-sm" onclick="window.editTemplate(${t.id})">Edit</button>
          <button class="btn btn-secondary btn-sm text-red" onclick="window.deleteTemplate(${t.id})" title="Delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M3 6h18"></path>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      </div>
    `).join('');
  }

  // ==========================================================
  // TEMPLATE MODAL
  // ==========================================================

  function openTemplateModal(template = null) {
    if (template) {
      document.getElementById('templateModalTitle').textContent = 'Edit Template';
      document.getElementById('templateId').value = template.id;
      document.getElementById('templateTitle').value = template.title;
      document.getElementById('templateType').value = template.workout_type || 'strength';
      document.getElementById('templateDescription').value = template.description || '';
      currentTemplateExercises = (template.exercises || []).map(ex => ({
         exercise_id: ex.exercise_id,
         name: ex.name,
         target_sets: ex.target_sets || 3,
         target_reps_min: ex.target_reps_min || '',
         target_reps_max: ex.target_reps_max || '',
         target_weight_kg: ex.target_weight_kg || '',
         target_rpe: ex.target_rpe || ''
      }));
    } else {
      document.getElementById('templateModalTitle').textContent = 'Create Workout Template';
      templateForm.reset();
      document.getElementById('templateId').value = '';
      currentTemplateExercises = [];
    }
    renderTemplateExercises();
    templateModal.classList.add('active');
  }

  function closeTemplateModal() {
    templateModal.classList.remove('active');
  }

  // ==========================================================
  // TEMPLATE EXERCISES
  // ==========================================================

  function renderTemplateExercises() {
    if (currentTemplateExercises.length === 0) {
      templateEmptyExercisesMsg.style.display = 'block';
      templateExercisesList.querySelectorAll('.workout-exercise-group').forEach(el => el.remove());
      return;
    }
    templateEmptyExercisesMsg.style.display = 'none';

    // Clear old existing but keep the empty message element
    templateExercisesList.querySelectorAll('.workout-exercise-group').forEach(el => el.remove());

    currentTemplateExercises.forEach((ex, index) => {
      const groupEl = document.createElement('div');
      groupEl.className = 'workout-exercise-group';
      groupEl.innerHTML = `
        <div class="workout-exercise-header">
          <div class="workout-exercise-title">
            <span class="workout-exercise-number">${index + 1}</span>
            <span>${window.escapeHtml(ex.name)}</span>
          </div>
          <button type="button" class="workout-exercise-remove" onclick="window.removeTemplateExercise(${index})" title="Remove Exercise">&times;</button>
        </div>
        <div class="template-exercise-targets" style="display: flex; gap: 1rem; flex-wrap: wrap; margin-top: 1rem;">
           <div class="form-group" style="flex: 1; min-width: 80px;">
             <label>Sets</label>
             <input type="number" class="t-sets" data-idx="${index}" value="${ex.target_sets}" min="1">
           </div>
           <div class="form-group" style="flex: 1; min-width: 80px;">
             <label>Min Reps</label>
             <input type="number" class="t-rmin" data-idx="${index}" value="${ex.target_reps_min}">
           </div>
           <div class="form-group" style="flex: 1; min-width: 80px;">
             <label>Max Reps</label>
             <input type="number" class="t-rmax" data-idx="${index}" value="${ex.target_reps_max}">
           </div>
           <div class="form-group" style="flex: 1; min-width: 80px;">
             <label>Weight (kg)</label>
             <input type="number" class="t-wt" data-idx="${index}" value="${ex.target_weight_kg}" step="0.5">
           </div>
           <div class="form-group" style="flex: 1; min-width: 80px;">
             <label>RPE</label>
             <input type="number" class="t-rpe" data-idx="${index}" value="${ex.target_rpe}" min="1" max="10">
           </div>
        </div>
      `;
      templateExercisesList.appendChild(groupEl);
    });

    // Add event listeners to update model
    templateExercisesList.querySelectorAll('input').forEach(inp => {
       inp.addEventListener('change', (e) => {
          const idx = parseInt(e.target.dataset.idx);
          const val = e.target.value === '' ? null : Number(e.target.value);
          if (e.target.classList.contains('t-sets')) currentTemplateExercises[idx].target_sets = val;
          if (e.target.classList.contains('t-rmin')) currentTemplateExercises[idx].target_reps_min = val;
          if (e.target.classList.contains('t-rmax')) currentTemplateExercises[idx].target_reps_max = val;
          if (e.target.classList.contains('t-wt')) currentTemplateExercises[idx].target_weight_kg = val;
          if (e.target.classList.contains('t-rpe')) currentTemplateExercises[idx].target_rpe = val;
       });
    });
  }

  window.removeTemplateExercise = (index) => {
    currentTemplateExercises.splice(index, 1);
    renderTemplateExercises();
  };

  // When adding exercise from the catalog, we need to know if we are in a Template or a Workout
  // We'll hijack window.addExerciseToBuilder
  const originalAddExercise = window.addExerciseToBuilder;
  window.addExerciseToBuilder = async (exerciseId) => {
    if (templateModal.classList.contains('active')) {
      // Add to template
      try {
        const res = await window.api.get('/api/fitness/exercises/' + exerciseId);
        const ex = res.data;
        currentTemplateExercises.push({
          exercise_id: ex.id,
          name: ex.name,
          target_sets: 3,
          target_reps_min: '',
          target_reps_max: '',
          target_weight_kg: '',
          target_rpe: ''
        });
        renderTemplateExercises();
        document.getElementById('catalogModal').classList.remove('active'); // Close catalog
      } catch (err) {
        console.error(err);
      }
    } else {
      // Add to normal workout
      if (originalAddExercise) originalAddExercise(exerciseId);
    }
  };

  // ==========================================================
  // SAVE, EDIT, DELETE
  // ==========================================================

  templateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('templateId').value;
    const payload = {
       title: document.getElementById('templateTitle').value,
       workout_type: document.getElementById('templateType').value,
       description: document.getElementById('templateDescription').value,
       exercises: currentTemplateExercises
    };

    try {
      if (id) {
        await window.api.put('/api/fitness/templates/' + id, payload);
      } else {
        await window.api.post('/api/fitness/templates', payload);
      }
      closeTemplateModal();
      loadTemplates();
    } catch (err) {
      console.error(err);
      alert('Failed to save template: ' + (err.response?.data?.error || err.message));
    }
  });

  window.editTemplate = async (id) => {
    try {
      const res = await window.api.get('/api/fitness/templates/' + id);
      openTemplateModal(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  window.deleteTemplate = async (id) => {
    if (!confirm('Are you sure you want to delete this template?')) return;
    try {
      await window.api.delete('/api/fitness/templates/' + id);
      loadTemplates();
    } catch (err) {
      console.error(err);
    }
  };

  // ==========================================================
  // START WORKOUT FROM TEMPLATE
  // ==========================================================
  window.startWorkoutFromTemplate = async (id) => {
    try {
      const res = await window.api.post('/api/fitness/templates/' + id + '/start');
      const draft = res.data;
      if (window.loadDraftWorkout) {
        window.loadDraftWorkout(draft);
      }
    } catch (err) {
      console.error(err);
      alert('Failed to start template');
    }
  };

  // ==========================================================
  // EVENTS
  // ==========================================================
  createTemplateBtn?.addEventListener('click', () => openTemplateModal(null));
  closeTemplateModalBtn?.addEventListener('click', closeTemplateModal);
  cancelTemplateBtn?.addEventListener('click', closeTemplateModal);
  addTemplateExerciseBtn?.addEventListener('click', () => {
    document.getElementById('catalogModal').classList.add('active');
  });

  // Expose global init
  window.loadTemplates = loadTemplates;

  // Call once on boot
  loadTemplates();
});
