// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

/**
 * Updated mixin for optional fields configuration functionality
 * Now reads configuration from Vuex store (project-level) instead of component-level
 */
export default {
    methods: {
        shouldShowField(fieldName) {
            // Get configuration from store instead of local component data
            const fieldConfig = this.$store.getters.getOptionalFieldsConfig;
            
            // If no configuration is loaded, don't show optional fields
            if (!fieldConfig) {
                return false;
            }
            
            // Check if the current node type has configuration for this field
            const nodeType = this.getNodeType();
            return fieldConfig[nodeType] && fieldConfig[nodeType].includes(fieldName);
        },
        
        // Abstract methods that must be implemented by components using this mixin
        getNodeType() {
            throw new Error('getNodeType() must be implemented by the component using optionalFieldsMixin');
        },
        
        getValidFields() {
            throw new Error('getValidFields() must be implemented by the component using optionalFieldsMixin');
        }
    }
};