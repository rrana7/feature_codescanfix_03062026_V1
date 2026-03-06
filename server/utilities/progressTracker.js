// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const EventEmitter = require('events');
const crypto = require('crypto');

/**
 * Progress Tracker for long-running import operations
 * Uses EventEmitter to send real-time progress updates via Server-Sent Events
 */
class ProgressTracker extends EventEmitter {
    constructor() {
        super();
        this.sessions = new Map(); // sessionId -> { startTime, lastUpdate, status }
    }

    /**
     * Create a new progress tracking session
     * @returns {string} sessionId - Unique identifier for this progress session
     */
    createSession() {
        const sessionId = crypto.randomUUID();
        this.sessions.set(sessionId, {
            startTime: Date.now(),
            lastUpdate: Date.now(),
            status: 'active'
        });
        
        // Auto-cleanup after 5 minutes
        setTimeout(() => this.endSession(sessionId), 5 * 60 * 1000);
        
        return sessionId;
    }

    /**
     * Send a progress update for a session
     * @param {string} sessionId - The session identifier
     * @param {string} step - Current step name/description
     * @param {number} progress - Progress percentage (0-100)
     * @param {Object} data - Additional data to send
     */
    sendProgress(sessionId, step, progress = null, data = {}) {
        if (!this.sessions.has(sessionId)) {
            console.warn(`Progress update for unknown session: ${sessionId}`);
            return;
        }

        const session = this.sessions.get(sessionId);
        session.lastUpdate = Date.now();

        const progressData = {
            sessionId,
            step,
            progress,
            timestamp: Date.now(),
            ...data
        };

        this.emit(`progress:${sessionId}`, progressData);
    }

    /**
     * Send an error for a session
     * @param {string} sessionId - The session identifier
     * @param {string} error - Error message
     */
    sendError(sessionId, error) {
        if (!this.sessions.has(sessionId)) {
            console.warn(`Error for unknown session: ${sessionId}`);
            return;
        }

        const errorData = {
            sessionId,
            error,
            timestamp: Date.now()
        };

        this.emit(`error:${sessionId}`, errorData);
        this.endSession(sessionId);
    }

    /**
     * Mark a session as complete
     * @param {string} sessionId - The session identifier
     * @param {Object} result - Final result data
     */
    sendComplete(sessionId, result = {}) {
        if (!this.sessions.has(sessionId)) {
            console.warn(`Complete for unknown session: ${sessionId}`);
            return;
        }

        const completeData = {
            sessionId,
            timestamp: Date.now(),
            ...result
        };

        this.emit(`complete:${sessionId}`, completeData);
        this.endSession(sessionId);
    }

    /**
     * End a progress session and clean up
     * @param {string} sessionId - The session identifier
     */
    endSession(sessionId) {
        if (this.sessions.has(sessionId)) {
            const session = this.sessions.get(sessionId);
            session.status = 'ended';
            
            // Remove all listeners for this session after a short delay
            setTimeout(() => {
                this.removeAllListeners(`progress:${sessionId}`);
                this.removeAllListeners(`error:${sessionId}`);
                this.removeAllListeners(`complete:${sessionId}`);
                this.sessions.delete(sessionId);
            }, 1000);
        }
    }

    /**
     * Check if a session exists and is active
     * @param {string} sessionId - The session identifier
     * @returns {boolean}
     */
    hasSession(sessionId) {
        return this.sessions.has(sessionId) && this.sessions.get(sessionId).status === 'active';
    }
}

// Singleton instance
const progressTracker = new ProgressTracker();

module.exports = progressTracker;
