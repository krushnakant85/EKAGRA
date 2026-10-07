
import { requestJson, requireAuth } from '../utils/api.js';

let volumeChart = null;
let muscleChart = null;

async function loadAnalytics(period = '30d') {
  const loadingEl = document.getElementById('analyticsLoading');
  const contentEl = document.getElementById('analyticsContent');
  const emptyEl = document.getElementById('analyticsEmpty');

  loadingEl.style.display = 'block';
  contentEl.style.display = 'none';
  emptyEl.style.display = 'none';

  try {
    const res = await requestJson(`/api/fitness/analytics?period=${period}`);
    if (res.statusCode === 200 && res.data?.data) {
      const data = res.data.data;
      if (data.summary.total_workouts === 0) {
        loadingEl.style.display = 'none';
        emptyEl.style.display = 'block';
      } else {
        renderAnalytics(data);
        loadingEl.style.display = 'none';
        contentEl.style.display = 'block';
      }
    } else {
      loadingEl.innerHTML = 'Failed to load analytics data.';
    }
  } catch (err) {
    loadingEl.innerHTML = 'An error occurred while loading analytics.';
    console.error(err);
  }
}

function formatChange(changeObj) {
  if (!changeObj) return `<span class="change-neutral">No previous data</span>`;
  const pct = changeObj.percent_change;
  const curr = changeObj.current;
  const prev = changeObj.previous;

  if (prev === 0 && curr > 0) return `<span class="change-positive">${curr} → ${prev} (+100%)</span>`;
  if (prev === 0 && curr === 0) return `<span class="change-neutral">0 → 0</span>`;

  const sign = pct > 0 ? '+' : '';
  const cssClass = pct > 0 ? 'change-positive' : (pct < 0 ? 'change-negative' : 'change-neutral');
  return `${prev} → ${curr} <span class="${cssClass}">(${sign}${pct}%)</span>`;
}

function renderAnalytics(data) {
  // 1. Summary Cards
  const summaryGrid = document.getElementById('summaryGrid');
  summaryGrid.innerHTML = `
    <div class="analytics-card" style="text-align: center;">
      <h3 style="border:none; margin:0; color:var(--text-muted); font-size:0.85rem; font-weight:normal;">WORKOUTS</h3>
      <div style="font-size:2rem; font-weight:600; color:var(--text-primary); margin-top:0.5rem;">${data.summary.total_workouts}</div>
    </div>
    <div class="analytics-card" style="text-align: center;">
      <h3 style="border:none; margin:0; color:var(--text-muted); font-size:0.85rem; font-weight:normal;">TRAINING TIME</h3>
      <div style="font-size:2rem; font-weight:600; color:var(--text-primary); margin-top:0.5rem;">${data.summary.total_duration_minutes} min</div>
    </div>
    <div class="analytics-card" style="text-align: center;">
      <h3 style="border:none; margin:0; color:var(--text-muted); font-size:0.85rem; font-weight:normal;">SETS</h3>
      <div style="font-size:2rem; font-weight:600; color:var(--text-primary); margin-top:0.5rem;">${data.summary.total_sets}</div>
    </div>
    <div class="analytics-card" style="text-align: center;">
      <h3 style="border:none; margin:0; color:var(--text-muted); font-size:0.85rem; font-weight:normal;">VOLUME</h3>
      <div style="font-size:2rem; font-weight:600; color:var(--text-primary); margin-top:0.5rem;">${data.summary.total_volume.toLocaleString()} kg</div>
    </div>
    <div class="analytics-card" style="text-align: center;">
      <h3 style="border:none; margin:0; color:var(--text-muted); font-size:0.85rem; font-weight:normal;">AVG SESSION</h3>
      <div style="font-size:2rem; font-weight:600; color:var(--text-primary); margin-top:0.5rem;">${data.summary.average_workout_duration} min</div>
    </div>
    <div class="analytics-card" style="text-align: center;">
      <h3 style="border:none; margin:0; color:var(--text-muted); font-size:0.85rem; font-weight:normal;">AVG VOLUME</h3>
      <div style="font-size:2rem; font-weight:600; color:var(--text-primary); margin-top:0.5rem;">${data.summary.average_volume_per_workout.toLocaleString()} kg</div>
    </div>
  `;

  // 2. Weekly Comparison
  const compGrid = document.getElementById('weeklyComparisonGrid');
  if (data.comparison) {
    compGrid.innerHTML = `
      <div>
        <div style="color:var(--text-muted); font-size:0.85rem; margin-bottom:0.25rem;">Workouts</div>
        <div class="metric-comparison">${formatChange(data.comparison.workouts)}</div>
      </div>
      <div>
        <div style="color:var(--text-muted); font-size:0.85rem; margin-bottom:0.25rem;">Sets</div>
        <div class="metric-comparison">${formatChange(data.comparison.sets)}</div>
      </div>
      <div>
        <div style="color:var(--text-muted); font-size:0.85rem; margin-bottom:0.25rem;">Volume</div>
        <div class="metric-comparison">${formatChange(data.comparison.volume)}</div>
      </div>
      <div>
        <div style="color:var(--text-muted); font-size:0.85rem; margin-bottom:0.25rem;">Duration</div>
        <div class="metric-comparison">${formatChange(data.comparison.duration)}</div>
      </div>
    `;
  } else {
    compGrid.innerHTML = '<div class="change-neutral">Not enough previous data for comparison.</div>';
  }

  // 3. Render Charts
  renderCharts(data);

  // 4. Muscle Breakdown Table
  const tbody = document.getElementById('muscleTableBody');
  if (data.muscle_distribution && data.muscle_distribution.length > 0) {
    tbody.innerHTML = data.muscle_distribution.map(m => `
      <tr>
        <td style="font-weight:500;">${m.muscle_name}</td>
        <td>${m.sets}</td>
        <td>${m.volume.toLocaleString()} kg</td>
        <td>${m.exercises_count}</td>
      </tr>
    `).join('');
  } else {
    tbody.innerHTML = '<tr><td colspan="4" class="change-neutral" style="text-align:center;">No training data for muscles yet.</td></tr>';
  }

  // 5. Top Exercises
  const topList = document.getElementById('topExercisesList');
  if (data.top_exercises && data.top_exercises.length > 0) {
    const maxSets = Math.max(...data.top_exercises.map(e => e.sets));
    topList.innerHTML = data.top_exercises.map((e, i) => `
      <div>
        <div style="display:flex; justify-content:space-between; font-size:0.9rem; margin-bottom:0.25rem;">
          <span style="font-weight:500;">${i+1}. ${e.exercise_name}</span>
          <span style="color:var(--text-muted);">${e.sets} sets</span>
        </div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill" style="width: ${Math.round((e.sets/maxSets)*100)}%;"></div>
        </div>
      </div>
    `).join('');
  } else {
    topList.innerHTML = '<div class="change-neutral">No exercises logged yet.</div>';
  }

  // 6. Consistency
  const conStats = document.getElementById('consistencyStats');
  conStats.innerHTML = `
    <div>
      <div style="font-size:1.5rem; font-weight:600; color:var(--text-primary);">${data.consistency.longest_daily_streak} days</div>
      <div style="color:var(--text-muted); font-size:0.85rem;">Longest Daily Streak</div>
    </div>
    <div>
      <div style="font-size:1.5rem; font-weight:600; color:var(--text-primary);">${data.summary.total_workouts}</div>
      <div style="color:var(--text-muted); font-size:0.85rem;">Workouts this Period</div>
    </div>
  `;

  // 7. Training Types
  const typeList = document.getElementById('trainingTypesList');
  if (data.training_types && data.training_types.length > 0) {
    typeList.innerHTML = data.training_types.map(t => {
      const volText = t.total_volume > 0 ? ` • ${t.total_volume.toLocaleString()} kg` : '';
      return `
        <div style="padding:1rem; background:rgba(255,255,255,0.03); border-radius:8px;">
          <div style="font-weight:600; margin-bottom:0.5rem; text-transform:capitalize;">${t.workout_type}</div>
          <div style="font-size:0.9rem; color:var(--text-secondary);">${t.workouts_count} workouts • ${t.total_duration} min${volText}</div>
        </div>
      `;
    }).join('');
  } else {
    typeList.innerHTML = '<div class="change-neutral">No training types logged yet.</div>';
  }

  // 8. Recent PRs
  const prsList = document.getElementById('recentPrsList');
  if (data.recent_prs && data.recent_prs.length > 0) {
    prsList.innerHTML = data.recent_prs.map(pr => `
      <div style="display:flex; justify-content:space-between; padding:0.75rem 0; border-bottom:1px solid var(--border-color);">
        <span style="font-weight:500;">${pr.exercise_name}</span>
        <span style="color:#10b981; font-weight:600;">${pr.max_weight_kg} kg</span>
      </div>
    `).join('');
  } else {
    prsList.innerHTML = '<div class="change-neutral">No recent personal records.</div>';
  }
}

function renderCharts(data) {
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: '#94a3b8' } }
    },
    scales: {
      x: { ticks: { color: '#64748b' }, grid: { color: '#1e293b' } },
      y: { ticks: { color: '#64748b' }, grid: { color: '#1e293b' } }
    }
  };

  // 1. Volume Trend
  const volCtx = document.getElementById('volumeChart');
  if (volumeChart) volumeChart.destroy();
  if (volCtx) {
    const labels = data.volume_trend.map(t => t.date);
    const volumes = data.volume_trend.map(t => t.total_volume);

    volumeChart = new Chart(volCtx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'Total Volume (kg)',
          data: volumes,
          backgroundColor: '#3b82f6',
          borderRadius: 4
        }]
      },
      options: chartOptions
    });
  }

  // 2. Muscle Distribution
  const musCtx = document.getElementById('muscleChart');
  if (muscleChart) muscleChart.destroy();
  if (musCtx) {
    const sorted = [...data.muscle_distribution].sort((a,b) => b.percentage - a.percentage);
    const labels = sorted.map(m => `${m.muscle_name} (${m.percentage}%)`);
    const values = sorted.map(m => m.percentage);

    muscleChart = new Chart(musCtx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: [
            '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
            '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'
          ],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: { color: '#94a3b8' }
          }
        },
        cutout: '70%'
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  requireAuth();

  loadAnalytics('30d');

  document.querySelectorAll('.date-filter-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.date-filter-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      loadAnalytics(e.target.dataset.period);
    });
  });
});
