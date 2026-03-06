// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

const path = require('path');

// Fix pdf-parse FontLoader crash on Node.js v25+ (must run before any module loads pdf-parse)
const { setupPdfJsCompat } = require('./utilities/pdfCanvasMock');
setupPdfJsCompat();

const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const bodyParser = require('body-parser');
const cors = require('cors');
const enforce = require('express-sslify');

// Library and instance for CSRF token creation
const csrf = require('csrf');
const tokens = new csrf();

// Import different Express route files
const projectRoutes = require('./routes/projects.js');
const dataflowRoutes = require('./routes/dataflows.js');
const credentialsRoutes = require('./routes/credentials.js');
const filesRoutes = require('./routes/files.js');
const databasesRoutes = require('./routes/databases.js');
const usersRoutes = require('./routes/users.js');
const roleRoutes = require('./routes/roles.js');
const changeLogs = require('./routes/changeLogs.js');
const functions = require('./routes/functions.js');
const dataStoresRoutes = require('./routes/data-stores.js');
const dashboardsRoutes = require('./routes/dashboards.js');
let modelsRoutes = null;
let invokeRoutes = null;

if (process.env.AI_FEATURES_ENABLED?.toLowerCase() === 'yes') {
    modelsRoutes = require('./routes/models.js');
    invokeRoutes = require('./routes/invoke.js');
    // Note: agent and personas routes are loaded after Key Vault initialization
}

// Function to validate input field data
const { validateInputField, validateNodeProperties } = require('./utilities/dataHelperFunctions.js');


// Setup Express application
const app = express();

// Load environment variables
require('dotenv').config();

// Setup Application connection port
const appPort = process.env.APP_PORT || 443;

// Configure Express to trust proxy (required for Azure App Gateway)
app.set('trust proxy', 1);

// Configure middleware - disable caching
app.use((_, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

// Configure middleware - force HTTPS if NODE_ENV is set to 'prod'
if (process.env.NODE_ENV === 'prod') {
    app.use(enforce.HTTPS({ trustProtoHeader: true }));
}

// Configure middleware - browser HTTPS and content origin settings (for security)
app.use(helmet.hsts({ maxAge: 365 * 24 * 60 * 60 })); // 365 days

// Configure middleware - cookies and sessions
app.use(cookieParser());
app.use(session({
    secret: process.env.SESSION_SECRET || require('crypto').randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: true,
    rolling: true,
    cookie: {
        secure: process.env.NODE_ENV === 'prod',
        maxAge: 60 * 60 * 1000 // 60 minutes
    }
}));

// Configure middleware - enable automatic request body parsing
app.use(bodyParser.json({ limit: '100mb' }));
app.use(bodyParser.urlencoded({ limit: '100mb', extended: true }));

// Configure middleware - allow for CORS
app.use(cors());

// Middleware to generate a CSRF token
app.use((req, res, next) => {
    if (!req.session.csrfToken) {
        const csrfToken = tokens.create(req.session.id);
        res.cookie('csrfToken', csrfToken, { 
            httpOnly: true, 
            secure: true,
            sameSite: 'none'
        });
        req.session.csrfToken = csrfToken;
    }
    next();
});

// Middleware to validate the CSRF token
app.use((req, res, next) => {
    // Skip CSRF protection for the /api/csrf-token endpoint, external invoke API calls, and non-API routes
    if (req.path === '/api/csrf-token' || (req.method === 'POST' && req.path.startsWith('/api/invoke/')) || !req.path.startsWith('/api')) {
        return next();
    }

    // Skip CSRF for SSE progress endpoint (GET request, can't send custom headers)
    if (req.path.startsWith('/api/dataflows/import/progress/')) {
        return next();
    }

    const token = req.headers['csrf-token'] || req.body.csrfToken || req.query.csrfToken;
    if (!tokens.verify(req.session.id, token)) {
        return res.status(403).send('CSRF token mismatch');
    }
    next();
});

// Configure middleware to validate input fields based on the specified validation rules
app.use((req, res, next) => {
    // Skip input validation for external invoke API routes (callers send arbitrary payloads)
    if (req.method === 'POST' && req.path.startsWith('/api/invoke/')) {
        return next();
    }

    // Skip validation for SSE progress endpoint (sessionId is UUID format)
    if (req.path.startsWith('/api/dataflows/import/progress/') || req.path.startsWith('/api/dataflows/import/session')) {
        return next();
    }
    
    // Validate route parameters
    for (const paramName in req.params) {
        const isValid = validateInputField(paramName, req.params[paramName]);
        if (!isValid) {
            return res.status(400).json({ error: `Invalid value for parameter: ${paramName}` });
        }
    }

    // Validate request body fields
    for (const fieldName in req.body) {
        // Validate node properties
        if (fieldName === 'nodeData' && req.body.nodeData.props) {
            const node = { data: req.body.nodeData };
            const nodeValidation = validateNodeProperties(node);
            if (!nodeValidation.isValid) {
                return res.status(400).json({ error: `Error while validating node property values:\n${nodeValidation.errors.join('\n')}` });
            }
        
        // Regular field case
        } else {
            const isValid = validateInputField(fieldName, req.body[fieldName]);
            if (!isValid) {
                return res.status(400).json({ error: `Invalid value for field: ${fieldName}` });
            }
        }
    }

    // Validate query parameters
    for (const queryParam in req.query) {
        const isValid = validateInputField(queryParam, req.query[queryParam]);
        if (!isValid) {
            return res.status(400).json({ error: `Invalid value for query parameter: ${queryParam}` });
        }
    }

    // If all validations pass, proceed to the next middleware
    next();
});

// Configure middleware -  static folder with files for client
app.use(express.static(path.join(__dirname, 'public')));

// Configure application routing
app.use('/api', projectRoutes);
app.use('/api', dataflowRoutes);
app.use('/api', credentialsRoutes);
app.use('/api', filesRoutes);
app.use('/api', databasesRoutes);
app.use('/api', usersRoutes);
app.use('/api', roleRoutes);
app.use('/api', changeLogs);
app.use('/api', functions);
app.use('/api', dataStoresRoutes);
app.use('/api', dashboardsRoutes);
if (modelsRoutes) {
    app.use('/api', modelsRoutes);
}
if (invokeRoutes) {
    app.use('/api', invokeRoutes);
}
// Note: agent and personas routes are registered after Key Vault initialization

// Endpoint to get CSRF token
app.get('/api/csrf-token', (req, res) => {
    res.json({ csrfToken: req.session.csrfToken });
});

// Endpoint to get environment variables
app.get('/api/parameters', (req, res) => {
    res.json({ 
        enableGenAI: (process.env.AI_FEATURES_ENABLED || 'no').toLowerCase(),
        storageProvider: (process.env.STORAGE_PROVIDER || 'AWS').toUpperCase(),
        synapseEndpoint: process.env.AZURE_SYNAPSE_ENDPOINT || ''
    });
});

// Initialize secrets and start server
(async () => {
    try {
        // Initialize AI secrets from Key Vault if configured (only if AI features enabled)
        if (process.env.AI_FEATURES_ENABLED?.toLowerCase() === 'yes') {
            const AI_Interface = require('./interfaces/AI_Interface');
            await AI_Interface.initializeSecrets();
            
            // Load AI-dependent routes after secrets are initialized
            const agentRoutes = require('./routes/agent.js');
            const personasRoutes = require('./routes/personas.js');
            app.use('/api', agentRoutes);
            app.use('/api', personasRoutes);
        }
        
        // Configure handler for SPA page (must be registered after all API routes)
        app.get(/.*/, (req, res) => {
            return res.sendFile(path.join(__dirname, 'public/index.html'));
        });
        
        // Start application on configured port
        app.listen(appPort, () => {
            console.log(`Successfully started application server`);
        });
    } catch (error) {
        console.error('Failed to initialize application:', error);
        process.exit(1);
    }
})();
