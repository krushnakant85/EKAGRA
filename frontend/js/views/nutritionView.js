import { authService } from '../services/authService.js';
import { nutritionService } from '../services/nutritionService.js';

class NutritionView {
  constructor() {
    this.selectedDate = this.getTodayString();
    this.dailyData = null;
    this.foodsCatalog = [];
    this.builderItems = [];
    this.activeFilter = 'all';

    // Current meal ID for "Add Item to Meal" modal
    this.activeMealIdForNewItem = null;

    // Global reference for modal callbacks
    if (typeof window !== 'undefined') {
      window.nutritionViewInstance = this;
    }
  }

  getTodayString() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  formatDisplayDate(dateStr) {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }

  async init() {
    // 1. Auth Guard
    if (!authService.isAuthenticated()) {
      window.location.href = 'login.html';
      return;
    }

    // 2. Setup User Pill
    const user = authService.getUser();
    const userNameEl = document.getElementById('userDisplayName') || document.getElementById('navUserName');
    const userAvatarEl = document.getElementById('userAvatarInitials') || document.getElementById('navUserAvatar');
    if (userNameEl && user) {
      userNameEl.textContent = user.full_name || user.email || 'Student';
    }
    if (userAvatarEl && user) {
      userAvatarEl.textContent = (user.full_name ? user.full_name[0] : (user.email ? user.email[0] : 'S')).toUpperCase();
    }

    // Sign out button
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => authService.logout());
    }

    // 3. Cache DOM Elements
    this.cacheElements();

    // 4. Bind Events
    this.bindEvents();

    // 5. Initial Data Load
    await Promise.all([
      this.loadCatalog(),
      this.loadDailyNutrition(this.selectedDate)
    ]);
  }

  cacheElements() {
    // Summary values
    this.caloriesTodayVal = document.getElementById('caloriesTodayVal');
    this.proteinTodayVal = document.getElementById('proteinTodayVal');
    this.carbsTodayVal = document.getElementById('carbsTodayVal');
    this.fatTodayVal = document.getElementById('fatTodayVal');
    this.fiberTodayVal = document.getElementById('fiberTodayVal');
    this.calorieTargetWrapper = document.getElementById('calorieTargetWrapper');
    this.targetProgressBar = document.getElementById('targetProgressBar');
    this.targetComparisonText = document.getElementById('targetComparisonText');
    this.targetRemainingText = document.getElementById('targetRemainingText');

    // Date navigation
    this.currentDateDisplay = document.getElementById('currentDateDisplay');
    this.prevDayBtn = document.getElementById('prevDayBtn');
    this.nextDayBtn = document.getElementById('nextDayBtn');
    this.todayBtn = document.getElementById('todayBtn');
    this.datePickerInput = document.getElementById('datePickerInput');

    // Meals grid container
    this.mealsContainer = document.getElementById('mealsContainer');

    // Modals
    this.logMealModal = document.getElementById('logMealModal');
    this.customFoodModal = document.getElementById('customFoodModal');
    this.catalogModal = document.getElementById('catalogModal');
    this.historyModal = document.getElementById('historyModal');
    this.addItemModal = document.getElementById('addItemModal');

    // Toast
    this.toastContainer = document.getElementById('toastContainer');
  }

  bindEvents() {
    // Date Nav
    this.prevDayBtn?.addEventListener('click', () => this.shiftDate(-1));
    this.nextDayBtn?.addEventListener('click', () => this.shiftDate(1));
    this.todayBtn?.addEventListener('click', () => {
      this.selectedDate = this.getTodayString();
      this.loadDailyNutrition(this.selectedDate);
    });
    this.datePickerInput?.addEventListener('change', (e) => {
      if (e.target.value) {
        this.selectedDate = e.target.value;
        this.loadDailyNutrition(this.selectedDate);
      }
    });

    // Filter pills
    const filterPills = document.querySelectorAll('.filter-pill');
    filterPills.forEach(pill => {
      pill.addEventListener('click', () => {
        filterPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        this.activeFilter = pill.dataset.filter || 'all';
        this.renderMeals();
      });
    });

    // Action buttons
    document.getElementById('openLogMealBtn')?.addEventListener('click', () => this.openLogMealModal());
    document.getElementById('heroLogMealBtn')?.addEventListener('click', () => this.openLogMealModal());
    document.getElementById('openCustomFoodBtn')?.addEventListener('click', () => this.openCustomFoodModal());
    document.getElementById('openCatalogBtn')?.addEventListener('click', () => this.openCatalogModal());
    document.getElementById('openHistoryBtn')?.addEventListener('click', () => this.openHistoryModal());

    // Close modal buttons
    document.querySelectorAll('.modal-close-btn, .modal-cancel-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('active'));
      });
    });

    // Modal background overlay clicks
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.classList.remove('active');
      });
    });

    // Log Meal Form & Builder
    this.setupLogMealForm();

    // Add Item Modal Form
    this.setupAddItemModalForm();

    // Custom Food Form
    this.setupCustomFoodForm();

    // Catalog Search
    this.setupCatalogSearch();

    // History Period Buttons
    this.setupHistoryPeriodTabs();
  }

  shiftDate(days) {
    const parts = this.selectedDate.split('-');
    const cur = new Date(parts[0], parts[1] - 1, parts[2]);
    cur.setDate(cur.getDate() + days);
    const pad = n => String(n).padStart(2, '0');
    this.selectedDate = `${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`;
    this.loadDailyNutrition(this.selectedDate);
  }

  showToast(message, type = 'success') {
    if (!this.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    this.toastContainer.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  // ==========================================================================
  // DATA LOADING
  // ==========================================================================

  async loadCatalog() {
    try {
      // Fetch full catalog (system foods + user's custom foods, up to 500)
      const res = await nutritionService.getFoods({ limit: 500 });
      this.foodsCatalog = res.foods || [];
      this.populateFoodSelects(this.foodsCatalog);
      this._bindFoodSearchInputs();
    } catch (err) {
      console.error('Failed to load foods catalog:', err);
    }
  }

  /**
   * Populate both food selects with the given list of foods.
   * @param {Array} foods - Array of food objects to display.
   */
  populateFoodSelects(foods, searchTerm = '') {
    const configs = [
      {
        sel: document.getElementById('builderFoodSelect'),
        emptyEl: document.getElementById('builderSearchEmptyState'),
        placeholder: 'Select a food to add...'
      },
      {
        sel: document.getElementById('addItemFoodSelect'),
        emptyEl: document.getElementById('addItemSearchEmptyState'),
        placeholder: 'Select a food...'
      }
    ];

    const list = Array.isArray(foods) ? foods : [];

    configs.forEach(({ sel, emptyEl, placeholder }) => {
      if (!sel) return;
      // Preserve the currently-selected value across re-renders
      const currentVal = sel.value;
      sel.innerHTML = `<option value="">${placeholder}</option>`;
      list.forEach(f => {
        const opt = document.createElement('option');
        opt.value = f.id;
        const brandStr = (f.brand && f.brand !== 'Generic') ? ` (${f.brand})` : '';
        const customBadge = f.is_custom ? ' \u2605' : '';
        const catBadge = f.category ? ` [${f.category}]` : '';
        opt.textContent = `${f.name}${brandStr}${catBadge} \u2022 ${f.calories_per_serving} kcal / ${f.serving_quantity}${f.serving_unit}${customBadge}`;
        sel.appendChild(opt);
      });
      // Restore selection if it still exists in filtered list
      if (currentVal && list.some(f => String(f.id) === currentVal)) {
        sel.value = currentVal;
      }

      // Empty state guidance with option to create custom food
      if (emptyEl) {
        if (list.length === 0 && searchTerm) {
          emptyEl.style.display = 'block';
          const safeTerm = String(searchTerm).replace(/[&<>"']/g, '');
          emptyEl.innerHTML = `No foods found matching "<strong>${safeTerm}</strong>". <button type="button" class="btn btn-secondary" style="display:inline-block; margin-left:0.5rem; padding:2px 8px; font-size:0.75rem;" onclick="window.nutritionViewInstance.openCustomFoodWithPrefill('${safeTerm}')">+ Add Custom Food</button>`;
        } else {
          emptyEl.style.display = 'none';
          emptyEl.innerHTML = '';
        }
      }
    });
  }

  /**
   * Bind the search filter inputs above the food selects.
   * Typing triggers a debounced API search with aliases support.
   */
  _bindFoodSearchInputs() {
    const pairs = [
      { input: document.getElementById('builderFoodSearch') },
      { input: document.getElementById('addItemFoodSearch') }
    ];

    let debounceTimer = null;

    const doSearch = async (term) => {
      try {
        if (term.trim() === '') {
          // Empty term: restore full catalog from cache
          this.populateFoodSelects(this.foodsCatalog, '');
        } else {
          // Non-empty: query the API so the full database and aliases are searched
          const res = await nutritionService.getFoods({ search: term.trim(), limit: 100 });
          this.populateFoodSelects(res.foods || [], term.trim());
        }
      } catch (err) {
        console.error('Food search error:', err);
      }
    };

    pairs.forEach(({ input }) => {
      if (!input) return;
      input.addEventListener('input', () => {
        const term = input.value;
        // Sync the sibling search input
        pairs.forEach(p => { if (p.input && p.input !== input) p.input.value = term; });
        // Debounce: wait 250ms after the user stops typing before hitting the API
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => doSearch(term), 250);
      });
    });
  }


  async loadDailyNutrition(dateStr) {
    try {
      this.currentDateDisplay.textContent = this.formatDisplayDate(dateStr);
      if (this.datePickerInput) this.datePickerInput.value = dateStr;

      const res = await nutritionService.getDailyNutrition(dateStr);
      this.dailyData = res;

      this.renderSummary();
      this.renderMeals();
    } catch (err) {
      console.error('Failed to load daily nutrition:', err);
      this.showToast(err.message || 'Failed to load nutrition data', 'error');
    }
  }

  // ==========================================================================
  // RENDERING
  // ==========================================================================

  renderSummary() {
    if (!this.dailyData) return;
    const totals = this.dailyData.totals || { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };

    this.caloriesTodayVal.textContent = `${Math.round(totals.calories).toLocaleString()} kcal`;
    this.proteinTodayVal.textContent = `${Math.round(totals.protein * 10) / 10} g`;
    this.carbsTodayVal.textContent = `${Math.round(totals.carbs * 10) / 10} g`;
    this.fatTodayVal.textContent = `${Math.round(totals.fat * 10) / 10} g`;
    this.fiberTodayVal.textContent = `${Math.round(totals.fiber * 10) / 10} g`;

    // Calorie Target Integration
    const target = this.dailyData.calorie_target;
    if (target && target.target_calories > 0) {
      if (this.calorieTargetWrapper) this.calorieTargetWrapper.style.display = 'block';
      const pct = Math.min(100, Math.max(0, target.percentage));
      if (this.targetProgressBar) this.targetProgressBar.style.width = `${pct}%`;
      if (this.targetComparisonText) {
        this.targetComparisonText.textContent = `${Math.round(target.actual_calories)} / ${target.target_calories} kcal (${target.percentage}%)`;
      }
      if (this.targetRemainingText) {
        if (target.difference_calories <= 0) {
          this.targetRemainingText.textContent = `Remaining: ${Math.round(target.remaining_calories)} kcal (Est.)`;
        } else {
          this.targetRemainingText.textContent = `Surplus: +${Math.round(target.difference_calories)} kcal (Est.)`;
        }
      }
    } else {
      if (this.calorieTargetWrapper) this.calorieTargetWrapper.style.display = 'none';
    }
  }

  renderMeals() {
    if (!this.mealsContainer) return;
    this.mealsContainer.innerHTML = '';

    const meals = this.dailyData?.meals || [];
    const filteredMeals = this.activeFilter === 'all'
      ? meals
      : meals.filter(m => m.meal_type === this.activeFilter);

    if (filteredMeals.length === 0) {
      this.mealsContainer.innerHTML = `
        <div class="meals-empty-state">
          <div class="empty-icon">🥗</div>
          <h3>No Meals Logged for This Day</h3>
          <p>Click "Log Meal" to record your breakfast, lunch, dinner, or healthy snacks.</p>
          <button class="btn btn-primary" style="margin-top: 1rem;" onclick="document.getElementById('openLogMealBtn').click()">
            + Log First Meal
          </button>
        </div>
      `;
      return;
    }

    filteredMeals.forEach(meal => {
      const card = this.createMealCard(meal);
      this.mealsContainer.appendChild(card);
    });
  }

  createMealCard(meal) {
    const card = document.createElement('div');
    card.className = 'meal-card';

    // Format time
    let timeStr = '';
    if (meal.consumed_at) {
      const match = String(meal.consumed_at).match(/(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/);
      if (match) {
        const h = parseInt(match[4], 10);
        const m = match[5];
        const ampm = h >= 12 ? 'PM' : 'AM';
        const displayH = h % 12 || 12;
        timeStr = `${displayH}:${m} ${ampm}`;
      } else {
        const t = new Date(meal.consumed_at);
        if (!isNaN(t.getTime())) {
          timeStr = t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
        }
      }
    }

    const badgeClass = `badge-${meal.meal_type}`;
    const items = meal.items || [];

    card.innerHTML = `
      <div class="meal-card-header">
        <div class="meal-title-group">
          <span class="meal-type-badge ${badgeClass}">${meal.meal_type}</span>
          <span class="meal-time-text">${timeStr}</span>
          ${meal.notes ? `<span style="font-size:0.8rem; color:var(--text-muted); font-style:italic;">— "${meal.notes}"</span>` : ''}
        </div>
        <div class="meal-header-actions">
          <button class="btn btn-secondary btn-sm add-item-btn" data-meal-id="${meal.id}">
            + Add Food
          </button>
          <button class="icon-btn-sm delete delete-meal-btn" data-meal-id="${meal.id}" title="Delete meal">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </div>
      </div>

      <div class="meal-card-body">
        ${items.length === 0 ? `
          <div style="padding: 1.5rem; text-align: center; color: var(--text-muted); font-size: 0.85rem;">
            No food items in this meal yet. Click "+ Add Food" above.
          </div>
        ` : `
          <table class="meal-items-table">
            <thead>
              <tr>
                <th>Food Item</th>
                <th>Quantity</th>
                <th>Calories</th>
                <th>Protein</th>
                <th>Carbs</th>
                <th>Fat</th>
                <th>Fiber</th>
                <th style="text-align: right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(it => `
                <tr>
                  <td>
                    <span class="food-cell-title">${it.food_name}</span>
                    ${it.food_brand ? `<span class="food-cell-brand">${it.food_brand}</span>` : ''}
                  </td>
                  <td><strong>${it.quantity}</strong> ${it.serving_unit}</td>
                  <td style="color:#c084fc; font-weight:600;">${Math.round(it.calculated_calories)} kcal</td>
                  <td>${it.calculated_protein_g}g</td>
                  <td>${it.calculated_carbs_g}g</td>
                  <td>${it.calculated_fat_g}g</td>
                  <td>${it.calculated_fiber_g}g</td>
                  <td style="text-align: right;">
                    <div class="item-action-btns" style="justify-content: flex-end;">
                      <button class="icon-btn-sm edit-item-btn" data-meal-id="${meal.id}" data-item-id="${it.id}" data-quantity="${it.quantity}" title="Edit portion quantity">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                        </svg>
                      </button>
                      <button class="icon-btn-sm delete delete-item-btn" data-meal-id="${meal.id}" data-item-id="${it.id}" title="Remove item">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                          <line x1="18" y1="6" x2="6" y2="18"/>
                          <line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `}
      </div>

      <div class="meal-totals-bar">
        <span style="font-size:0.8rem; font-weight:600; text-transform:uppercase; color:var(--text-secondary);">
          Meal Total (${items.length} items)
        </span>
        <div class="meal-macros-list">
          <div class="macro-badge-item">
            <span class="macro-dot dot-calories"></span>
            <strong>${Math.round(meal.total_calories)}</strong> kcal
          </div>
          <div class="macro-badge-item">
            <span class="macro-dot dot-protein"></span>
            <strong>${meal.total_protein_g}</strong>g P
          </div>
          <div class="macro-badge-item">
            <span class="macro-dot dot-carbs"></span>
            <strong>${meal.total_carbs_g}</strong>g C
          </div>
          <div class="macro-badge-item">
            <span class="macro-dot dot-fat"></span>
            <strong>${meal.total_fat_g}</strong>g F
          </div>
          <div class="macro-badge-item">
            <span class="macro-dot dot-fiber"></span>
            <strong>${meal.total_fiber_g}</strong>g Fib
          </div>
        </div>
      </div>
    `;

    // Event listeners inside card
    card.querySelector('.delete-meal-btn')?.addEventListener('click', () => this.handleDeleteMeal(meal.id));
    card.querySelector('.add-item-btn')?.addEventListener('click', () => this.openAddItemModal(meal.id));

    card.querySelectorAll('.delete-item-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const mealId = btn.dataset.mealId;
        const itemId = btn.dataset.itemId;
        this.handleDeleteItem(mealId, itemId);
      });
    });

    card.querySelectorAll('.edit-item-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const mealId = btn.dataset.mealId;
        const itemId = btn.dataset.itemId;
        const curQty = btn.dataset.quantity;
        this.handleEditItem(mealId, itemId, curQty);
      });
    });

    return card;
  }

  // ==========================================================================
  // ACTIONS: MEALS & ITEMS
  // ==========================================================================

  async handleDeleteMeal(mealId) {
    if (!confirm('Are you sure you want to delete this meal and all its items?')) return;
    try {
      await nutritionService.deleteMeal(mealId);
      this.showToast('Meal deleted successfully');
      await this.loadDailyNutrition(this.selectedDate);
    } catch (err) {
      this.showToast(err.message || 'Failed to delete meal', 'error');
    }
  }

  async handleDeleteItem(mealId, itemId) {
    try {
      await nutritionService.deleteMealItem(mealId, itemId);
      this.showToast('Item removed from meal');
      await this.loadDailyNutrition(this.selectedDate);
    } catch (err) {
      this.showToast(err.message || 'Failed to remove item', 'error');
    }
  }

  async handleEditItem(mealId, itemId, currentQty) {
    const newQtyStr = prompt('Enter new portion quantity:', currentQty);
    if (!newQtyStr) return;
    const newQty = parseFloat(newQtyStr);
    if (isNaN(newQty) || newQty <= 0) {
      this.showToast('Quantity must be a positive number', 'error');
      return;
    }

    try {
      await nutritionService.updateMealItem(mealId, itemId, { quantity: newQty });
      this.showToast('Portion updated and nutrition recalculated');
      await this.loadDailyNutrition(this.selectedDate);
    } catch (err) {
      this.showToast(err.message || 'Failed to update portion', 'error');
    }
  }

  // ==========================================================================
  // LOG MEAL MODAL & BUILDER
  // ==========================================================================

  openLogMealModal() {
    this._currentMealSubmissionId = null;
    this.builderItems = [];
    this.renderBuilderItemsList();

    const consumedAtInput = document.getElementById('mealConsumedAtInput');
    if (consumedAtInput) {
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      consumedAtInput.value = `${this.selectedDate}T${timeStr}`;

      if (this.selectedDate === this.getTodayString()) {
        consumedAtInput.max = `${this.selectedDate}T${timeStr}`;
      } else {
        consumedAtInput.removeAttribute('max');
      }
    }

    const titleInput = document.getElementById('mealNotesInput');
    if (titleInput) titleInput.value = '';

    this.resetBuilderInputs();
    this.logMealModal?.classList.add('active');
  }

  resetBuilderInputs() {
    const sel = document.getElementById('builderFoodSelect');
    const qty = document.getElementById('builderFoodQty');
    const unitDisplay = document.getElementById('builderUnitDisplay');
    const preview = document.getElementById('builderLivePreview');

    if (sel) sel.value = '';
    if (qty) qty.value = '';
    if (unitDisplay) unitDisplay.textContent = 'g';
    if (preview) {
      preview.innerHTML = `
        <div>Calories: <strong>0 kcal</strong></div>
        <div>Protein: <strong>0 g</strong></div>
        <div>Carbs: <strong>0 g</strong></div>
        <div>Fat: <strong>0 g</strong></div>
      `;
    }
  }

  setupLogMealForm() {
    const foodSelect = document.getElementById('builderFoodSelect');
    const foodQty = document.getElementById('builderFoodQty');
    const unitDisplay = document.getElementById('builderUnitDisplay');
    const previewBox = document.getElementById('builderLivePreview');
    const addBtn = document.getElementById('addFoodToBuilderBtn');
    const mealForm = document.getElementById('logMealForm');

    // Live nutrition calculation on change
    const updatePreview = () => {
      const foodId = parseInt(foodSelect?.value, 10);
      const qty = parseFloat(foodQty?.value);
      const food = this.foodsCatalog.find(f => f.id === foodId);

      if (food && unitDisplay) {
        unitDisplay.textContent = food.serving_unit;
      }

      if (!food || isNaN(qty) || qty <= 0) {
        if (previewBox) {
          previewBox.innerHTML = `
            <div>Calories: <strong>0 kcal</strong></div>
            <div>Protein: <strong>0 g</strong></div>
            <div>Carbs: <strong>0 g</strong></div>
            <div>Fat: <strong>0 g</strong></div>
          `;
        }
        return;
      }

      const multiplier = qty / food.serving_quantity;
      const cal = Math.round(food.calories_per_serving * multiplier * 10) / 10;
      const pro = Math.round(food.protein_g_per_serving * multiplier * 10) / 10;
      const carb = Math.round(food.carbs_g_per_serving * multiplier * 10) / 10;
      const fat = Math.round(food.fat_g_per_serving * multiplier * 10) / 10;

      if (previewBox) {
        previewBox.innerHTML = `
          <div>Calories: <strong style="color:#c084fc;">${cal} kcal</strong></div>
          <div>Protein: <strong style="color:#38bdf8;">${pro} g</strong></div>
          <div>Carbs: <strong style="color:#fbbf24;">${carb} g</strong></div>
          <div>Fat: <strong style="color:#fb7185;">${fat} g</strong></div>
        `;
      }
    };

    foodSelect?.addEventListener('change', updatePreview);
    foodQty?.addEventListener('input', updatePreview);

    // Add to builder list
    addBtn?.addEventListener('click', () => {
      const foodId = parseInt(foodSelect?.value, 10);
      const qty = parseFloat(foodQty?.value);
      const food = this.foodsCatalog.find(f => f.id === foodId);

      if (!food) {
        this.showToast('Please select a food item', 'error');
        return;
      }
      if (isNaN(qty) || qty <= 0) {
        this.showToast('Please enter a valid positive quantity', 'error');
        return;
      }

      const multiplier = qty / food.serving_quantity;
      this.builderItems.push({
        food_id: food.id,
        food_name: food.name,
        food_brand: food.brand,
        serving_unit: food.serving_unit,
        quantity: qty,
        calculated_calories: Math.round(food.calories_per_serving * multiplier * 10) / 10,
        calculated_protein_g: Math.round(food.protein_g_per_serving * multiplier * 10) / 10
      });

      this.renderBuilderItemsList();
      this.resetBuilderInputs();
    });

    // Form submit
    mealForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.isSubmittingMeal) return;

      const mealType = document.getElementById('mealTypeInput')?.value;
      const consumedAtRaw = document.getElementById('mealConsumedAtInput')?.value;
      const notes = document.getElementById('mealNotesInput')?.value;

      if (!consumedAtRaw) {
        this.showToast('Please select date and time', 'error');
        return;
      }

      if (this.builderItems.length === 0) {
        this.showToast('Please add at least one food item to this meal', 'error');
        return;
      }

      // Construct timezone-aware ISO string for user's local timezone (e.g. "2026-10-18T12:05:00+05:30")
      const localDate = new Date(consumedAtRaw);
      const offsetMin = -localDate.getTimezoneOffset();
      const sign = offsetMin >= 0 ? '+' : '-';
      const pad = n => String(Math.abs(n)).padStart(2, '0');
      const offsetStr = `${sign}${pad(Math.floor(Math.abs(offsetMin) / 60))}:${pad(Math.abs(offsetMin) % 60)}`;
      const timeWithSec = consumedAtRaw.length === 16 ? consumedAtRaw + ':00' : consumedAtRaw;
      const consumedAtIsoWithTz = `${timeWithSec}${offsetStr}`;

      const mealDate = consumedAtRaw.split('T')[0];
      const submitBtn = document.getElementById('saveMealSubmitBtn');

      if (!this._currentMealSubmissionId) {
        this._currentMealSubmissionId = `meal_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      }

      this.isSubmittingMeal = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving...';
      }

      try {
        await nutritionService.createMeal({
          meal_type: mealType,
          consumed_at: consumedAtIsoWithTz,
          timezone_offset: localDate.getTimezoneOffset(),
          notes,
          idempotency_key: this._currentMealSubmissionId,
          items: this.builderItems.map(it => ({ food_id: it.food_id, quantity: it.quantity }))
        });

        this.showToast('Meal logged successfully!');
        this.logMealModal?.classList.remove('active');
        this._currentMealSubmissionId = null;

        // If the meal was logged for a different date than current selectedDate, switch to that date
        if (mealDate && mealDate !== this.selectedDate) {
          this.selectedDate = mealDate;
          if (this.datePickerInput) this.datePickerInput.value = mealDate;
        }

        // Re-load daily nutrition so meals list and daily totals immediately update without manual refresh
        await this.loadDailyNutrition(this.selectedDate);

        // Reset builder items
        this.builderItems = [];
        this.renderBuilderItemsList();
        this.resetBuilderInputs();
      } catch (err) {
        this.showToast(err.message || 'Failed to log meal', 'error');
      } finally {
        this.isSubmittingMeal = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Save Meal';
        }
      }
    });
  }

  renderBuilderItemsList() {
    const list = document.getElementById('builderItemsList');
    if (!list) return;

    if (this.builderItems.length === 0) {
      list.innerHTML = '<div style="color:var(--text-muted); font-size:0.8rem; text-align:center; padding:0.5rem;">No foods added to this meal yet.</div>';
      return;
    }

    list.innerHTML = this.builderItems.map((it, idx) => `
      <div class="builder-item-row">
        <div>
          <strong>${it.food_name}</strong>
          <span style="color:var(--text-muted); font-size:0.75rem;"> • ${it.quantity} ${it.serving_unit} (${it.calculated_calories} kcal, ${it.calculated_protein_g}g P)</span>
        </div>
        <button type="button" class="icon-btn-sm delete" data-index="${idx}" title="Remove">
          &times;
        </button>
      </div>
    `).join('');

    list.querySelectorAll('.delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index, 10);
        this.builderItems.splice(idx, 1);
        this.renderBuilderItemsList();
      });
    });
  }

  // ==========================================================================
  // ADD FOOD ITEM TO EXISTING MEAL
  // ==========================================================================

  openAddItemModal(mealId) {
    this.activeMealIdForNewItem = mealId;
    const foodSelect = document.getElementById('addItemFoodSelect');
    const qtyInput = document.getElementById('addItemQtyInput');
    const unitDisplay = document.getElementById('addItemUnitDisplay');
    const previewBox = document.getElementById('addItemLivePreview');

    if (foodSelect) foodSelect.value = '';
    if (qtyInput) qtyInput.value = '';
    if (unitDisplay) unitDisplay.textContent = 'g';
    if (previewBox) {
      previewBox.innerHTML = `
        <div>Calories: <strong>0 kcal</strong></div>
        <div>Protein: <strong>0 g</strong></div>
      `;
    }

    this.addItemModal?.classList.add('active');
  }

  setupAddItemModalForm() {
    const foodSelect = document.getElementById('addItemFoodSelect');
    const qtyInput = document.getElementById('addItemQtyInput');
    const unitDisplay = document.getElementById('addItemUnitDisplay');
    const previewBox = document.getElementById('addItemLivePreview');
    const form = document.getElementById('addItemForm');

    const updatePreview = () => {
      const foodId = parseInt(foodSelect?.value, 10);
      const qty = parseFloat(qtyInput?.value);
      const food = this.foodsCatalog.find(f => f.id === foodId);

      if (food && unitDisplay) {
        unitDisplay.textContent = food.serving_unit;
      }

      if (!food || isNaN(qty) || qty <= 0) {
        if (previewBox) {
          previewBox.innerHTML = `
            <div>Calories: <strong>0 kcal</strong></div>
            <div>Protein: <strong>0 g</strong></div>
          `;
        }
        return;
      }

      const multiplier = qty / food.serving_quantity;
      const cal = Math.round(food.calories_per_serving * multiplier * 10) / 10;
      const pro = Math.round(food.protein_g_per_serving * multiplier * 10) / 10;

      if (previewBox) {
        previewBox.innerHTML = `
          <div>Calories: <strong style="color:#c084fc;">${cal} kcal</strong></div>
          <div>Protein: <strong style="color:#38bdf8;">${pro} g</strong></div>
        `;
      }
    };

    foodSelect?.addEventListener('change', updatePreview);
    qtyInput?.addEventListener('input', updatePreview);

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.isSubmittingItem) return;

      const foodId = parseInt(foodSelect?.value, 10);
      const qty = parseFloat(qtyInput?.value);

      if (!this.activeMealIdForNewItem || !foodId || isNaN(qty) || qty <= 0) {
        this.showToast('Please select food and enter valid quantity', 'error');
        return;
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      this.isSubmittingItem = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Adding...';
      }

      try {
        await nutritionService.addMealItem(this.activeMealIdForNewItem, {
          food_id: foodId,
          quantity: qty
        });

        this.showToast('Food added to meal!');
        this.addItemModal?.classList.remove('active');
        await this.loadDailyNutrition(this.selectedDate);
      } catch (err) {
        this.showToast(err.message || 'Failed to add item', 'error');
      } finally {
        this.isSubmittingItem = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Add to Meal';
        }
      }
    });
  }

  // ==========================================================================
  // CUSTOM FOOD CREATION
  // ==========================================================================

  openCustomFoodModal() {
    document.getElementById('customFoodForm')?.reset();
    this.customFoodModal?.classList.add('active');
  }

  openCustomFoodWithPrefill(name = '') {
    document.getElementById('customFoodForm')?.reset();
    const nameInput = document.getElementById('cfName');
    if (nameInput && name) {
      nameInput.value = name.trim();
    }
    this.catalogModal?.classList.remove('active');
    this.customFoodModal?.classList.add('active');
  }

  setupCustomFoodForm() {
    const form = document.getElementById('customFoodForm');
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();

      const name = document.getElementById('cfName')?.value;
      const brand = document.getElementById('cfBrand')?.value;
      const category = document.getElementById('cfCategory')?.value || null;
      const serving_unit = document.getElementById('cfUnit')?.value;
      const serving_quantity = parseFloat(document.getElementById('cfQuantity')?.value);
      const calories_per_serving = parseFloat(document.getElementById('cfCalories')?.value);
      const protein_g_per_serving = parseFloat(document.getElementById('cfProtein')?.value);
      const carbs_g_per_serving = parseFloat(document.getElementById('cfCarbs')?.value);
      const fat_g_per_serving = parseFloat(document.getElementById('cfFat')?.value);
      const fiber_g_per_serving = parseFloat(document.getElementById('cfFiber')?.value) || 0;

      try {
        await nutritionService.createCustomFood({
          name,
          brand,
          category,
          serving_unit,
          serving_quantity,
          calories_per_serving,
          protein_g_per_serving,
          carbs_g_per_serving,
          fat_g_per_serving,
          fiber_g_per_serving
        });

        this.showToast('Custom food created successfully!');
        this.customFoodModal?.classList.remove('active');
        await this.loadCatalog();
      } catch (err) {
        this.showToast(err.message || 'Failed to create food', 'error');
      }
    });
  }

  // ==========================================================================
  // FOOD CATALOG BROWSER
  // ==========================================================================

  openCatalogModal() {
    this.renderCatalogList(this.foodsCatalog);
    this.catalogModal?.classList.add('active');
  }

  setupCatalogSearch() {
    const searchInput = document.getElementById('catalogSearchInput');
    const categoryFilter = document.getElementById('catalogCategoryFilter');
    const unitFilter = document.getElementById('catalogUnitFilter');

    let debounceTimer = null;

    const runFilter = async () => {
      const q = searchInput?.value?.trim() || '';
      const cat = categoryFilter?.value || '';
      const u = unitFilter?.value || '';

      try {
        const res = await nutritionService.getFoods({
          search: q,
          category: cat,
          unit: u,
          limit: 300
        });
        this.renderCatalogList(res.foods || [], q);
      } catch (err) {
        console.error('Catalog search error:', err);
      }
    };

    searchInput?.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(runFilter, 250);
    });
    categoryFilter?.addEventListener('change', runFilter);
    unitFilter?.addEventListener('change', runFilter);
  }

  renderCatalogList(foods, query = '') {
    const list = document.getElementById('catalogFoodsList');
    if (!list) return;

    if (foods.length === 0) {
      const safeQuery = String(query).replace(/[&<>"']/g, '');
      list.innerHTML = `
        <div style="padding:2.5rem 1rem; text-align:center; color:var(--text-muted);">
          <div style="font-size:2rem; margin-bottom:0.5rem;">🔍</div>
          <p style="font-size:1rem; font-weight:600; color:var(--text-primary); margin-bottom:0.25rem;">No foods match your search ${safeQuery ? `("${safeQuery}")` : ''}</p>
          <p style="font-size:0.875rem; color:var(--text-secondary); margin-bottom:1rem;">You can search by Hindi transliterations (e.g. sabja, alsi, bhindi, dahi, atta) or add a custom food.</p>
          <button type="button" class="btn btn-secondary" onclick="window.nutritionViewInstance.openCustomFoodWithPrefill('${safeQuery}')">
            + Create Custom Food
          </button>
        </div>
      `;
      return;
    }

    list.innerHTML = `
      <table class="meal-items-table">
        <thead>
          <tr>
            <th>Food</th>
            <th>Category</th>
            <th>Serving</th>
            <th>Calories</th>
            <th>Protein</th>
            <th>Carbs</th>
            <th>Fat</th>
            <th>Type</th>
          </tr>
        </thead>
        <tbody>
          ${foods.map(f => `
            <tr>
              <td>
                <span class="food-cell-title">${f.name}</span>
                ${f.brand ? `<span class="food-cell-brand">${f.brand}</span>` : ''}
              </td>
              <td style="color:var(--text-secondary); text-transform:capitalize; font-size:0.85rem;">${f.category ? f.category.replace('_', ' ') : '—'}</td>
              <td>${f.serving_quantity} ${f.serving_unit}</td>
              <td style="color:#c084fc; font-weight:600;">${f.calories_per_serving} kcal</td>
              <td>${f.protein_g_per_serving}g</td>
              <td>${f.carbs_g_per_serving}g</td>
              <td>${f.fat_g_per_serving}g</td>
              <td>
                ${f.is_custom
                  ? '<span class="meal-type-badge badge-snack" style="font-size:0.65rem;">My Custom</span>'
                  : '<span class="meal-type-badge badge-lunch" style="font-size:0.65rem;">System</span>'}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  // ==========================================================================
  // NUTRITION HISTORY & TRENDS
  // ==========================================================================

  async openHistoryModal() {
    this.historyModal?.classList.add('active');
    await this.loadHistoryData(7);
  }

  setupHistoryPeriodTabs() {
    const tabBtns = document.querySelectorAll('.history-tab-btn');
    tabBtns.forEach(btn => {
      btn.addEventListener('click', async () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const days = parseInt(btn.dataset.days, 10) || 7;
        await this.loadHistoryData(days);
      });
    });
  }

  async loadHistoryData(days) {
    const list = document.getElementById('historyContentList');
    if (!list) return;

    try {
      list.innerHTML = '<div style="padding:2rem; text-align:center; color:var(--text-muted);">Loading history...</div>';
      const history = await nutritionService.getNutritionHistory({ days });

      if (!history || history.length === 0) {
        list.innerHTML = '<div style="padding:2rem; text-align:center; color:var(--text-muted);">No history available.</div>';
        return;
      }

      list.innerHTML = `
        <table class="history-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Meals</th>
              <th>Calories</th>
              <th>Protein</th>
              <th>Carbs</th>
              <th>Fat</th>
              <th>Fiber</th>
            </tr>
          </thead>
          <tbody>
            ${history.slice().reverse().map(h => `
              <tr>
                <td><strong>${this.formatDisplayDate(h.date)}</strong></td>
                <td>${h.meal_count} meals</td>
                <td style="color:#c084fc; font-weight:600;">${Math.round(h.calories)} kcal</td>
                <td>${h.protein}g</td>
                <td>${h.carbs}g</td>
                <td>${h.fat}g</td>
                <td>${h.fiber}g</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    } catch (err) {
      list.innerHTML = `<div style="padding:2rem; text-align:center; color:var(--color-danger, #f43f5e);">${err.message}</div>`;
    }
  }
}

// Instantiate and initialize view on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  const view = new NutritionView();
  view.init();
});
