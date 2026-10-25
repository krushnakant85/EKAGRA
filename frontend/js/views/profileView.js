import { authService } from '../services/authService.js';
import { profileService } from '../services/profileService.js';
import { calorieService } from '../services/calorieService.js';
import { showAlert, hideAlert, setButtonLoading, resetButtonLoading } from '../utils/dom.js';

document.addEventListener('DOMContentLoaded', () => {
  // 1. Auth Guard
  if (!authService.isAuthenticated()) {
    window.location.href = 'login.html';
    return;
  }

  // DOM Elements - Containers
  const profileLoading = document.getElementById('profileLoading');
  const profileForm = document.getElementById('profileForm');
  const alertContainer = document.getElementById('profileAlert');
  const saveBtn = document.getElementById('saveBtn');
  const logoutBtn = document.getElementById('logoutBtn');

  // DOM Elements - Calorie & Energy Section
  const recalculateCalorieBtn = document.getElementById('recalculateCalorieBtn');
  const calorieAlert = document.getElementById('calorieAlert');
  const calorieLoading = document.getElementById('calorieLoading');
  const calorieContent = document.getElementById('calorieContent');
  const calcInputWeight = document.getElementById('calcInputWeight');
  const calcInputHeight = document.getElementById('calcInputHeight');
  const calcInputAge = document.getElementById('calcInputAge');
  const calcInputActivity = document.getElementById('calcInputActivity');
  const calcBmrValue = document.getElementById('calcBmrValue');
  const calcTdeeValue = document.getElementById('calcTdeeValue');
  const calcDeficitValue = document.getElementById('calcDeficitValue');
  const calcSurplusValue = document.getElementById('calcSurplusValue');

  // DOM Elements - Header
  const userDisplayName = document.getElementById('userDisplayName');
  const userAvatarInitials = document.getElementById('userAvatarInitials');


  // DOM Elements - Form Fields: Personal
  const fullNameInput = document.getElementById('fullName');
  const emailInput = document.getElementById('email');
  const ageInput = document.getElementById('age');
  const genderSelect = document.getElementById('gender');
  const heightInput = document.getElementById('height_cm');
  const currentWeightInput = document.getElementById('current_weight_kg');
  const targetWeightInput = document.getElementById('target_weight_kg');
  const activityLevelSelect = document.getElementById('activity_level');

  // DOM Elements - Form Fields: Education
  const universityInput = document.getElementById('university');
  const majorInput = document.getElementById('major');
  const semesterInput = document.getElementById('current_semester');

  // DOM Elements - Form Fields: Daily Targets
  const studyHoursInput = document.getElementById('target_study_hours');
  const stepsInput = document.getElementById('target_steps');
  const waterLitersInput = document.getElementById('target_water_liters');
  const caloriesInput = document.getElementById('target_calories');

  // Logout Handler
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      authService.logout();
    });
  }

  // Clear validation state dynamically on input/change
  if (profileForm) {
    profileForm.querySelectorAll('input, select').forEach(field => {
      field.addEventListener('input', () => {
        field.classList.remove('is-invalid');
        hideAlert(alertContainer);
      });
      field.addEventListener('change', () => {
        field.classList.remove('is-invalid');
        hideAlert(alertContainer);
      });
    });
  }

  let currentProfileData = null;

  /**
   * Set user avatar initials
   */
  function updateAvatarInitials(name) {
    if (!userAvatarInitials || !name) return;
    const parts = name.trim().split(/\s+/);
    const initials = parts.length > 1
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : parts[0].substring(0, 2).toUpperCase();
    userAvatarInitials.textContent = initials;
  }

  /**
   * Populate form fields with profile data
   */
  function populateForm(profile) {
    currentProfileData = profile;

    // Header & User Identity
    if (userDisplayName) userDisplayName.textContent = profile.full_name || 'Student';
    updateAvatarInitials(profile.full_name);


    // Personal Information
    if (fullNameInput) fullNameInput.value = profile.full_name || '';
    if (emailInput) emailInput.value = profile.email || '';
    if (ageInput) ageInput.value = profile.age !== null ? profile.age : '';
    if (genderSelect) genderSelect.value = profile.gender || '';
    if (heightInput) heightInput.value = profile.height_cm !== null ? profile.height_cm : '';
    
    // Current Weight (kg)
    if (currentWeightInput) {
      currentWeightInput.value = (profile.current_weight_kg !== null && profile.current_weight_kg !== undefined)
        ? profile.current_weight_kg
        : '';
    }

    if (targetWeightInput) targetWeightInput.value = profile.target_weight_kg !== null ? profile.target_weight_kg : '';

    if (activityLevelSelect) activityLevelSelect.value = profile.activity_level || '';

    // Education
    if (universityInput) universityInput.value = profile.university || '';
    if (majorInput) majorInput.value = profile.major || '';
    if (semesterInput) semesterInput.value = profile.current_semester !== null ? profile.current_semester : '';

    // Daily Targets
    if (studyHoursInput) studyHoursInput.value = profile.target_study_hours !== null ? profile.target_study_hours : 4;
    if (stepsInput) stepsInput.value = profile.target_steps !== null ? profile.target_steps : 8000;
    if (waterLitersInput) waterLitersInput.value = profile.target_water_liters !== null ? profile.target_water_liters : 3;

    // Read-only Target Calories
    if (caloriesInput) {
      caloriesInput.value = profile.target_calories !== null
        ? `${profile.target_calories} kcal`
        : '2200 kcal';
    }
  }

  /**
   * Load profile data on page initialization
   */
  async function loadProfileData() {
    try {
      profileLoading.classList.remove('hidden');
      profileForm.classList.add('hidden');
      hideAlert(alertContainer);

      const profile = await profileService.getProfile();
      populateForm(profile);

      profileLoading.classList.add('hidden');
      profileForm.classList.remove('hidden');
    } catch (error) {
      console.error('Failed to load profile:', error);
      profileLoading.classList.add('hidden');
      showAlert(
        alertContainer,
        error.message || 'Unable to load profile information. Please verify connection to server.',
        'error'
      );
    }
  }

  /**
   * Validate all form fields before submission
   */
  function validateProfileForm() {
    let isValid = true;
    const errors = [];

    // Clear previous inline errors
    profileForm.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));

    // 1. Full Name
    const fullName = fullNameInput.value.trim();
    if (!fullName) {
      fullNameInput.classList.add('is-invalid');
      errors.push('Full Name is required.');
      isValid = false;
    } else if (fullName.length > 100) {
      fullNameInput.classList.add('is-invalid');
      errors.push('Full Name cannot exceed 100 characters.');
      isValid = false;
    }

    // 2. Age (13–100)
    const ageVal = ageInput.value.trim();
    if (ageVal !== '') {
      const age = Number(ageVal);
      if (!Number.isInteger(age) || age < 13 || age > 100) {
        ageInput.classList.add('is-invalid');
        errors.push('Age must be an integer between 13 and 100.');
        isValid = false;
      }
    }

    // 3. Height (50–250 cm)
    const heightVal = heightInput.value.trim();
    if (heightVal !== '') {
      const height = Number(heightVal);
      if (isNaN(height) || height < 50 || height > 250) {
        heightInput.classList.add('is-invalid');
        errors.push('Height must be a valid number between 50 and 250 cm.');
        isValid = false;
      }
    }

    // 4. Current Weight (20–300 kg)
    const currentWeightVal = currentWeightInput ? currentWeightInput.value.trim() : '';
    if (currentWeightVal !== '') {
      const currentWeight = Number(currentWeightVal);
      if (isNaN(currentWeight) || currentWeight < 20 || currentWeight > 300) {
        currentWeightInput.classList.add('is-invalid');
        errors.push('Current weight must be a valid number between 20 and 300 kg.');
        isValid = false;
      }
    }

    // 5. Target Weight (20–300 kg)
    const targetWeightVal = targetWeightInput.value.trim();
    if (targetWeightVal !== '') {
      const targetWeight = Number(targetWeightVal);
      if (isNaN(targetWeight) || targetWeight < 20 || targetWeight > 300) {
        targetWeightInput.classList.add('is-invalid');
        errors.push('Target weight must be a valid number between 20 and 300 kg.');
        isValid = false;
      }
    }

    // 6. Semester (1–20)
    const semVal = semesterInput ? semesterInput.value.trim() : '';
    if (semVal !== '') {
      const sem = Number(semVal);
      if (!Number.isInteger(sem) || sem < 1 || sem > 20) {
        semesterInput.classList.add('is-invalid');
        errors.push('Current semester must be a positive integer between 1 and 20.');
        isValid = false;
      }
    }

    // 7. Target Study Hours (0–24)
    const studyVal = studyHoursInput.value.trim();
    if (studyVal !== '') {
      const study = Number(studyVal);
      if (isNaN(study) || study < 0 || study > 24) {
        studyHoursInput.classList.add('is-invalid');
        errors.push('Target study hours must be between 0 and 24 hours.');
        isValid = false;
      }
    }

    // 8. Target Steps (0–100000)
    const stepsVal = stepsInput.value.trim();
    if (stepsVal !== '') {
      const steps = Number(stepsVal);
      if (!Number.isInteger(steps) || steps < 0 || steps > 100000) {
        stepsInput.classList.add('is-invalid');
        errors.push('Target steps must be an integer between 0 and 100,000.');
        isValid = false;
      }
    }

    // 9. Target Water (0–20 liters)
    const waterVal = waterLitersInput.value.trim();
    if (waterVal !== '') {
      const water = Number(waterVal);
      if (isNaN(water) || water < 0 || water > 20) {
        waterLitersInput.classList.add('is-invalid');
        errors.push('Target water must be between 0 and 20 liters.');
        isValid = false;
      }
    }

    return { isValid, errors };
  }

  // Form Submit Handler
  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert(alertContainer);

    const { isValid, errors } = validateProfileForm();
    if (!isValid) {
      showAlert(alertContainer, errors[0], 'error');
      return;
    }

    // Build payload with only allowed editable fields
    const payload = {
      full_name: fullNameInput.value.trim(),
      age: ageInput.value.trim() !== '' ? parseInt(ageInput.value.trim(), 10) : null,
      gender: genderSelect.value.trim() !== '' ? genderSelect.value.trim() : null,
      height_cm: heightInput.value.trim() !== '' ? parseFloat(heightInput.value.trim()) : null,
      current_weight_kg: currentWeightInput && currentWeightInput.value.trim() !== '' ? parseFloat(currentWeightInput.value.trim()) : null,
      target_weight_kg: targetWeightInput.value.trim() !== '' ? parseFloat(targetWeightInput.value.trim()) : null,
      activity_level: activityLevelSelect.value.trim() !== '' ? activityLevelSelect.value.trim() : null,
      university: universityInput ? (universityInput.value.trim() !== '' ? universityInput.value.trim() : null) : (currentProfileData?.university || null),
      major: majorInput ? (majorInput.value.trim() !== '' ? majorInput.value.trim() : null) : (currentProfileData?.major || null),
      current_semester: semesterInput ? (semesterInput.value.trim() !== '' ? parseInt(semesterInput.value.trim(), 10) : null) : (currentProfileData?.current_semester ?? null),
      target_study_hours: studyHoursInput.value.trim() !== '' ? parseFloat(studyHoursInput.value.trim()) : 0,
      target_steps: stepsInput.value.trim() !== '' ? parseInt(stepsInput.value.trim(), 10) : 0,
      target_water_liters: waterLitersInput.value.trim() !== '' ? parseFloat(waterLitersInput.value.trim()) : 0
    };


    setButtonLoading(saveBtn, 'Saving changes...');

    try {
      const updatedProfile = await profileService.updateProfile(payload);
      populateForm(updatedProfile);
      resetButtonLoading(saveBtn);
      showAlert(alertContainer, 'Profile updated successfully.', 'success');
      // Automatically refresh calorie estimate with updated profile inputs
      loadCalorieEstimate();
    } catch (error) {
      resetButtonLoading(saveBtn);
      console.error('Update profile error:', error);
      showAlert(alertContainer, error.message || 'Failed to update profile.', 'error');
    }
  });

  /**
   * Format activity level for display
   */
  function formatActivityLevel(level) {
    const map = {
      sedentary: 'Sedentary (1.20x)',
      light: 'Light (1.375x)',
      moderate: 'Moderate (1.55x)',
      very_active: 'Very Active (1.725x)',
      extremely_active: 'Extremely Active (1.90x)'
    };
    return map[level] || level || '--';
  }

  /**
   * Load or recalculate calorie and energy estimates via GET /api/calories/estimate
   */
  async function loadCalorieEstimate() {
    if (!calorieLoading || !recalculateCalorieBtn) return;

    // Ensure profile data is available from GET /api/profile
    if (!currentProfileData) {
      try {
        currentProfileData = await profileService.getProfile();
      } catch (err) {
        console.warn('Could not retrieve profile data for calorie estimation:', err);
      }
    }

    // Check missing profile fields using current_weight_kg from profile response (Requirements 1, 2, & 9)
    const missing = [];
    if (!currentProfileData || currentProfileData.age === null || currentProfileData.age === undefined || String(currentProfileData.age).trim() === '') {
      missing.push('age');
    }
    if (!currentProfileData || !currentProfileData.gender || String(currentProfileData.gender).trim() === '') {
      missing.push('gender');
    }
    if (!currentProfileData || currentProfileData.height_cm === null || currentProfileData.height_cm === undefined || String(currentProfileData.height_cm).trim() === '') {
      missing.push('height_cm');
    }
    if (!currentProfileData || !currentProfileData.activity_level || String(currentProfileData.activity_level).trim() === '') {
      missing.push('activity_level');
    }
    // Using current_weight_kg from GET /api/profile response
    const weightVal = currentProfileData ? currentProfileData.current_weight_kg : null;
    if (weightVal === null || weightVal === undefined || String(weightVal).trim() === '') {
      missing.push('weight_kg');
    }

    if (missing.length > 0) {
      // Reset numbers to placeholder
      if (calcBmrValue) calcBmrValue.textContent = '--';
      if (calcTdeeValue) calcTdeeValue.textContent = '--';
      if (calcDeficitValue) calcDeficitValue.textContent = '--';
      if (calcSurplusValue) calcSurplusValue.textContent = '--';

      const userFriendlyMessage = `Cannot calculate calorie estimate: Missing required profile data: ${missing.join(', ')}`;
      showAlert(calorieAlert, userFriendlyMessage, 'warning');
      return;
    }

    calorieLoading.classList.remove('hidden');
    recalculateCalorieBtn.disabled = true;
    hideAlert(calorieAlert);

    try {
      // Requirement 1 & 2: Use current_weight_kg, height_cm, age, gender, and activity_level directly from profile response
      const estimateParams = {
        age: currentProfileData.age,
        gender: currentProfileData.gender,
        height_cm: currentProfileData.height_cm,
        current_weight_kg: currentProfileData.current_weight_kg,
        activity_level: currentProfileData.activity_level
      };

      // Requirement 7: Send the correct profile values to GET /api/calories/estimate
      const result = await calorieService.getEstimate(estimateParams);
      const { inputs, calculation } = result;

      // Populate Inputs Used
      if (calcInputWeight) calcInputWeight.textContent = `${inputs.weight_kg} kg`;
      if (calcInputHeight) calcInputHeight.textContent = `${inputs.height_cm} cm`;
      if (calcInputAge) calcInputAge.textContent = `${inputs.age} yrs`;
      if (calcInputActivity) calcInputActivity.textContent = formatActivityLevel(inputs.activity_level);

      // Populate Calculated Metrics (Requirement 8)
      if (calcBmrValue) calcBmrValue.textContent = calculation.bmr.toLocaleString();
      if (calcTdeeValue) calcTdeeValue.textContent = calculation.tdee.toLocaleString();
      if (calcDeficitValue) calcDeficitValue.textContent = calculation.moderate_deficit_calories.toLocaleString();
      if (calcSurplusValue) calcSurplusValue.textContent = calculation.moderate_surplus_calories.toLocaleString();

      if (calorieContent) calorieContent.classList.remove('hidden');
    } catch (error) {
      console.warn('Calorie estimation notice:', error);
      // Reset numbers to placeholder
      if (calcBmrValue) calcBmrValue.textContent = '--';
      if (calcTdeeValue) calcTdeeValue.textContent = '--';
      if (calcDeficitValue) calcDeficitValue.textContent = '--';
      if (calcSurplusValue) calcSurplusValue.textContent = '--';

      const userFriendlyMessage = error.message || 'Unable to calculate calorie estimate. Please ensure profile info and latest weight are logged.';
      showAlert(calorieAlert, userFriendlyMessage, 'warning');
    } finally {
      calorieLoading.classList.add('hidden');
      recalculateCalorieBtn.disabled = false;
    }
  }


  // Recalculate Calorie Estimates Button
  if (recalculateCalorieBtn) {
    recalculateCalorieBtn.addEventListener('click', (e) => {
      e.preventDefault();
      loadCalorieEstimate();
    });
  }

  // Initial Load
  loadProfileData().then(() => {
    loadCalorieEstimate();
  });
});

