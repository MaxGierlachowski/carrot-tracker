/**
 * Carrot Tracker - Main Application
 * Handles page routing, tab switching, and app initialization
 */

// ========================================
// Configuration
// ========================================

const CONFIG = {
    defaultPage: 'tracker',
    pages: {
        tracker: {
            id: 'tracker',
            title: 'Tracker',
            icon: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>`,
            iconActive: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>`
        },
        statistics: {
            id: 'statistics',
            title: 'Statistics',
            icon: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg>`,
            iconActive: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg>`
        }
    }
};

// ========================================
// State
// ========================================

let currentPage = CONFIG.defaultPage;

// ========================================
// DOM Elements
// ========================================

const pageContent = document.getElementById('page-content');
const bottomNav = document.getElementById('bottom-nav');

// ========================================
// Page Content Generators
// ========================================

/**
 * Generate Tracker page content
 */
function getTrackerContent() {
    return `
        <header class="page-header">
            <h1>Tracker</h1>
        </header>
        <section class="tracker-section">
            <h2>Track Your Activity</h2>
            <p>This is the main tracking view. Add your tracking functionality here.</p>
            <div class="tracker-placeholder">
                <p>🥕 Carrot Tracker active</p>
                <p>Start tracking your progress!</p>
            </div>
        </section>
    `;
}

/**
 * Generate Statistics page content
 */
function getStatisticsContent() {
    return `
        <header class="page-header">
            <h1>Statistics</h1>
        </header>
        <section class="statistics-section">
            <div class="placeholder-message">
                <p>📊 Statistics coming soon</p>
                <p>This page will display your tracking statistics and insights.</p>
            </div>
        </section>
    `;
}

// ========================================
// Navigation
// ========================================

/**
 * Initialize the bottom navigation
 */
function initNavigation() {
    bottomNav.innerHTML = '';
    
    Object.values(CONFIG.pages).forEach(page => {
        const navItem = document.createElement('button');
        navItem.className = 'nav-item';
        navItem.setAttribute('data-page', page.id);
        navItem.setAttribute('aria-label', page.title);
        navItem.innerHTML = `
            <span class="nav-icon">${page.icon}</span>
            <span class="nav-label">${page.title}</span>
        `;
        
        navItem.addEventListener('click', () => switchPage(page.id));
        bottomNav.appendChild(navItem);
    });
}

/**
 * Switch to a different page
 * @param {string} pageId - The page ID to switch to
 */
function switchPage(pageId) {
    if (!CONFIG.pages[pageId]) {
        console.error(`Page "${pageId}" not found`);
        return;
    }
    
    currentPage = pageId;
    renderPage(pageId);
    updateNavigation(pageId);
}

/**
 * Update navigation active states
 * @param {string} activePageId - The currently active page ID
 */
function updateNavigation(activePageId) {
    const navItems = bottomNav.querySelectorAll('.nav-item');
    
    navItems.forEach(item => {
        const pageId = item.getAttribute('data-page');
        const page = CONFIG.pages[pageId];
        const iconEl = item.querySelector('.nav-icon');
        
        if (pageId === activePageId) {
            item.classList.add('active');
            iconEl.innerHTML = page.iconActive;
        } else {
            item.classList.remove('active');
            iconEl.innerHTML = page.icon;
        }
    });
}

// ========================================
// Page Rendering
// ========================================

/**
 * Render the content for a specific page
 * @param {string} pageId - The page ID to render
 */
function renderPage(pageId) {
    let content = '';
    
    switch (pageId) {
        case 'tracker':
            content = getTrackerContent();
            break;
        case 'statistics':
            content = getStatisticsContent();
            break;
        default:
            content = getTrackerContent();
    }
    
    pageContent.innerHTML = content;
}

// ========================================
// Initialization
// ========================================

/**
 * Initialize the application
 */
function init() {
    // Initialize navigation
    initNavigation();
    
    // Render default page
    renderPage(currentPage);
    updateNavigation(currentPage);
    
    console.log('🥕 Carrot Tracker initialized');
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
