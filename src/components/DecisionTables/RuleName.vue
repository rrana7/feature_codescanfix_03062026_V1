<template>
<v-textarea label="Rule Name" rows="5" v-model="rule.name" variant="solo" hide-details single-line no-resize flat clearable></v-textarea>

<v-divider></v-divider>

<v-card class="pt-2 pb-1 text-body-2" variant="plain">
    <v-icon class="px-4 cursor-pointer">mdi-drag-vertical</v-icon>
    <v-tooltip text="Rule Row Number">
        <template v-slot:activator="{ props: rowNumTooltipProps }">
            <span class="px-2" v-bind="rowNumTooltipProps">Row {{ this.index + 1 }}</span>
        </template>
    </v-tooltip>
    <v-tooltip text="Delete Rule" v-if="ruleGroup.rules.length > 1">
        <template v-slot:activator="{ props: deleteRuleTooltipProps }">
            <v-icon class="px-4" v-bind="deleteRuleTooltipProps" @click="openDeleteRuleDialog">mdi-trash-can-outline</v-icon>
        </template>
    </v-tooltip>
    <v-tooltip text="Cannot delete: must have at least 1 Rule" v-if="ruleGroup.rules.length <= 1">
        <template v-slot:activator="{ props: deleteRuleTooltipProps }">
            <v-icon class="px-4 cursor-not-allowed" v-bind="deleteRuleTooltipProps">mdi-trash-can-outline</v-icon>
        </template>
    </v-tooltip>
    <v-tooltip text="Duplicate Rule">
        <template v-slot:activator="{ props: dupeRuleTooltipProps }">
            <v-icon class="px-4" v-bind="dupeRuleTooltipProps" @click="duplicateRule">mdi-content-duplicate</v-icon>
        </template>
    </v-tooltip>
    <v-tooltip text="Add Comments">
        <template v-slot:activator="{ props: commentRuleTooltipProps }">
            <v-icon class="px-4" v-bind="commentRuleTooltipProps" @click="openCommentRuleDialog">mdi-comment-outline</v-icon>
        </template>
    </v-tooltip>
</v-card>

<v-dialog v-model="deleteRuleDialog" max-width="500px">
    <v-card class="pa-2">
        <v-card-title>
            <span class="text-h6">Are you sure you want to delete?</span>
        </v-card-title>
        <v-card-text>
            <p class="text-body-2">{{ this.ruleLabel }}</p>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeDeleteRuleDialog">
                Cancel
            </v-btn>
            <v-btn variant="text" @click="confirmDeleteRuleDialog">
                Delete
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>

<v-dialog v-model="commentRuleDialog" max-width="500px">
    <v-card class="pa-2">
        <v-card-title>
            <span class="text-h6">Add Rule Comments</span>
        </v-card-title>
        <v-card-text>
            <v-text-field label="Rule Name" :model-value="this.ruleLabel" variant="outlined" readonly></v-text-field>
            <v-textarea label="Rule Comments" rows="6" v-model="newRuleComments" variant="outlined" no-resize clearable></v-textarea>
        </v-card-text>
        <v-card-actions>
            <v-spacer></v-spacer>
            <v-btn variant="text" @click="closeCommentRuleDialog">
                Cancel
            </v-btn>
            <v-btn variant="text" @click="saveCommentRuleDialog">
                Save
            </v-btn>
        </v-card-actions>
    </v-card>
</v-dialog>
</template>

<script>
export default {
    name: 'RuleName',
    props: {
        index: Number,
        rule: Object,
        ruleGroup: Object
    },
    data() {
        return {
            deleteRuleDialog: false,
            commentRuleDialog: false,
            newRuleComments: ''
        };
    },
    methods: {
        openDeleteRuleDialog() {
            this.deleteRuleDialog = true;
        },
        closeDeleteRuleDialog() {
            this.deleteRuleDialog = false;
        },
        confirmDeleteRuleDialog() {
            this.deleteRuleDialog = false;

            const ruleGroup = this.ruleGroup;
            ruleGroup.rules.splice(this.index, 1);
        },
        openCommentRuleDialog() {
            this.commentRuleDialog = true;
            if (this.rule.comments) {
                this.newRuleComments = this.rule.comments;
            } else {
                this.newRuleComments = '';
            }
        },
        closeCommentRuleDialog() {
            this.commentRuleDialog = false;
        },
        saveCommentRuleDialog() {
            this.commentRuleDialog = false;
            this.rule.comments = this.newRuleComments;
        },
        duplicateRule() {
            const ruleGroup = this.ruleGroup;
            const ruleCopy = JSON.parse(JSON.stringify(this.rule));
            ruleCopy.name = `${ this.ruleLabel } - Copy`;
            ruleGroup.rules.push(ruleCopy);
        }
    },
    computed: {
        ruleLabel() {
            if (this.rule.name) {
                return this.rule.name;
            } else {
                return `Unnamed Rule (Row ${ this.index + 1 })`;
            }
        }
    }
}
</script>
