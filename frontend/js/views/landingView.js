/**
 * EKAGRA (एकाग्र) — Public Landing Page View Logic
 * frontend/js/views/landingView.js
 */

import { authService } from '../services/authService.js';

document.addEventListener('DOMContentLoaded', () => {
  const currentPath = window.location.pathname;

  // 1. Session check: If user is authenticated and navigating to root '/', seamlessly send to dashboard
  if (authService.isAuthenticated()) {
    if (currentPath === '/' || currentPath === '' || currentPath === '/index') {
      window.location.replace('/dashboard');
      return;
    }

    // If viewing /landing or /landing.html while authenticated, update CTAs to "Open Dashboard"
    const navSignInBtn = document.getElementById('navSignInBtn');
    const heroDemoBtn = document.getElementById('heroDemoBtn');
    const navDemoBtn = document.getElementById('navDemoBtn');
    const ctaDemoBtn = document.getElementById('ctaDemoBtn');

    if (navSignInBtn) {
      navSignInBtn.textContent = 'Dashboard';
      navSignInBtn.href = '/dashboard';
    }
    if (heroDemoBtn) {
      heroDemoBtn.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
        <span>Open Dashboard</span>
      `;
      heroDemoBtn.href = '/dashboard';
    }
    if (navDemoBtn) {
      navDemoBtn.textContent = 'Go to App';
      navDemoBtn.href = '/dashboard';
    }
    if (ctaDemoBtn) {
      ctaDemoBtn.textContent = 'Open Dashboard';
      ctaDemoBtn.href = '/dashboard';
    }
  }

  // 2. Mobile Menu Drawer Toggle
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileDrawer = document.getElementById('landingMobileDrawer');

  if (mobileMenuBtn && mobileDrawer) {
    mobileMenuBtn.addEventListener('click', () => {
      const isExpanded = mobileMenuBtn.getAttribute('aria-expanded') === 'true';
      mobileMenuBtn.setAttribute('aria-expanded', String(!isExpanded));
      mobileDrawer.classList.toggle('active', !isExpanded);
    });

    // Close mobile drawer on item click
    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileDrawer.classList.remove('active');
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // 3. Product Showcase Interactive Tabs
  const tabBtns = document.querySelectorAll('.showcase-tab-btn');
  const panels = document.querySelectorAll('.showcase-panel');
  const mockupAddress = document.getElementById('mockupAddress');

  const routeAddresses = {
    'dashboard': 'https://ekagra-amber.vercel.app/dashboard',
    'coding': 'https://ekagra-amber.vercel.app/coding',
    'nutrition': 'https://ekagra-amber.vercel.app/nutrition'
  };

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-target');
      if (!targetId) return;

      // Update button active state
      tabBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      // Update panel visibility
      panels.forEach((p) => {
        if (p.id === targetId) {
          p.classList.add('active');
        } else {
          p.classList.remove('active');
        }
      });

      // Update URL in mockup browser bar
      if (mockupAddress) {
        const key = targetId.replace('panel-', '');
        mockupAddress.textContent = routeAddresses[key] || 'https://ekagra-amber.vercel.app/dashboard';
      }
    });
  });

  // 4. One-Click Interactive Demo Launcher
  const demoLaunchers = document.querySelectorAll('[data-action="launch-demo"]');
  demoLaunchers.forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      // If user is already authenticated, allow normal link navigation
      if (authService.isAuthenticated()) {
        return;
      }

      e.preventDefault();
      const originalText = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `
        <svg class="spin-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="animation: spin 1s linear infinite;"><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg>
        <span>Launching Demo...</span>
      `;

      try {
        await authService.loginDemo();
        window.location.href = '/dashboard';
      } catch (err) {
        console.warn('Direct demo login failed, redirecting to login page with demo trigger:', err);
        window.location.href = 'login.html';
      }
    });
  });
});
