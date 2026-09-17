import { authService } from '../services/authService.js';

document.addEventListener('DOMContentLoaded', async () => {
  // Check if authenticated
  if (!authService.isAuthenticated()) {
    window.location.href = 'login.html';
    return;
  }

  const logoutBtn = document.getElementById('logoutBtn');
  const userDisplayName = document.getElementById('userDisplayName');
  const userEmail = document.getElementById('userEmail');
  const userAvatarInitials = document.getElementById('userAvatarInitials');
  const userUniversityBadge = document.getElementById('userUniversityBadge');
  const userMajorBadge = document.getElementById('userMajorBadge');
  const userSemesterBadge = document.getElementById('userSemesterBadge');

  const targetStudy = document.getElementById('targetStudy');
  const targetSteps = document.getElementById('targetSteps');
  const targetCalories = document.getElementById('targetCalories');
  const targetWater = document.getElementById('targetWater');

  // Handle Logout
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      authService.logout();
    });
  }

  // Fetch current authenticated user via GET /api/auth/me
  try {
    const user = await authService.getCurrentUser();
    if (!user) {
      authService.logout();
      return;
    }

    // Populate user profile info
    if (userDisplayName) userDisplayName.textContent = user.full_name || 'Student';
    if (userEmail) userEmail.textContent = user.email || '';

    // Initials for avatar
    if (userAvatarInitials && user.full_name) {
      const parts = user.full_name.trim().split(' ');
      const initials = parts.length > 1
        ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
        : parts[0].substring(0, 2).toUpperCase();
      userAvatarInitials.textContent = initials;
    }

    // Academic Badges
    if (userUniversityBadge) {
      userUniversityBadge.textContent = user.university ? `🏛️ ${user.university}` : '🏛️ University Student';
    }
    if (userMajorBadge) {
      userMajorBadge.textContent = user.major ? `📚 ${user.major}` : '📚 General Studies';
    }
    if (userSemesterBadge) {
      userSemesterBadge.textContent = user.current_semester ? `🗓️ Semester ${user.current_semester}` : '🗓️ Active Term';
    }

    // Daily Targets
    if (targetStudy) targetStudy.textContent = `${user.target_study_hours_daily || 4.0} hrs`;
    if (targetSteps) targetSteps.textContent = `${Number(user.target_steps_daily || 8000).toLocaleString()}`;
    if (targetCalories) targetCalories.textContent = `${Number(user.target_calories_daily || 2200).toLocaleString()} kcal`;
    if (targetWater) targetWater.textContent = `${Number(user.target_water_ml_daily || 3000).toLocaleString()} ml`;

  } catch (error) {
    console.error('Failed to load user profile:', error);
    // If 401 or unauthorized, authService redirects to login.html
  }
});
