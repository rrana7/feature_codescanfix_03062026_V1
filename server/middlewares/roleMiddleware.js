const mir = require("../interfaces/MongoDB_Interface_Roles");

const permissionsConfig = [
    { permission: 'deleteProject', methods: ['delete'], paths: [/projects/] },
    { permission: 'generateCode', methods: ['post'], paths: [/dataflows\/generateCode/] },
    { permission: 'createProject', methods: ['post'], paths: [/projects/, /dataflows\/import/] },
    { permission: 'updateProject', methods: ['put'], paths: [/projects/] },
    { permission: 'downloadProject', methods: ['post'], paths: [/dataflows\/download/] }
];

// Middleware function to check if the user has the necessary permissions to access a specific API route.
const checkRoleAccess = async (req, res, next) => {
    const roleId = req.headers['role'];
    const { method, path } = req;

    try {
        if(roleId) {
            const role = await mir.getRoleDetails(roleId);
            if (role) {
                const isAuthorized = permissionsConfig.some(permissionConfig => {
                    return role[permissionConfig.permission] &&
                           permissionConfig.methods.includes(method.toLowerCase()) &&
                           permissionConfig.paths.some(regex => regex.test(path));
                });
    
                if (isAuthorized) {
                    next();
                } else {
                    res.status(403).json({ message: 'Access Forbidden: You do not have the necessary permissions.' });
                }
            } else {
                res.status(404).json({ message: 'Role not found.' });
            }
        } else next();
    } catch (err) {
        res.status(500).json({ message: 'Internal server error', error: err });
    }
};

module.exports = { checkRoleAccess };
