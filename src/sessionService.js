import store from '@/store';

let logoutTimer;
let warningTimer;

// Session duration constants
const WARNING_DURATION = 3 * 60000; // 3 minutes in milliseconds
const TOTAL_SESSION_DURATION = 30 * 60000; // 30 minutes in milliseconds

/**
 * Starts the session timer.
 * Clears any existing timers and sets new timers for the warning and logout.
 */
const startSessionTimer = () => {
    store.dispatch('hideSessionWarning');
    clearTimeout(logoutTimer);
    clearTimeout(warningTimer);

    // Set the warning timer to trigger the session warning before the session expires
    warningTimer = setTimeout(() => {
        store.dispatch('showSessionWarning');
    }, TOTAL_SESSION_DURATION - WARNING_DURATION);

    // Set the logout timer to trigger the session timeout and redirect to the login page
    logoutTimer = setTimeout(() => {
        store.dispatch('sessionTimeout');
        window.location.href = '/login';
    }, TOTAL_SESSION_DURATION);
};

/**
 * Resets the session timer.
 * Clears the existing timers and starts a new session timer.
 */
const resetSessionTimer = () => {
    clearTimeout(logoutTimer);
    clearTimeout(warningTimer);
    startSessionTimer();
};

// Event listeners to reset the session timer on user activity
document.addEventListener('mousemove', resetSessionTimer);
document.addEventListener('keypress', resetSessionTimer);
window.addEventListener('scroll', resetSessionTimer);

// Export the session service object
export const sessionService = {
    startSessionTimer,
    resetSessionTimer,
};