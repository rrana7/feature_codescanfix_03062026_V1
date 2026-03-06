<template>
<v-card flat>
    <v-container fluid>
        <v-row>
            <v-col class="dt-column pa-0" cols="12" lg="2">
                <v-card class="py-2 px-4 w-100 h-100 text-wrap text-subtitle-1 font-weight-bold" variant="tonal">
                    <span>Rule Group</span>
                </v-card>
            </v-col>
            <v-col class="dt-column pa-0" cols="12" lg="5">
                <v-card class="py-2 px-4 w-100 h-100 text-wrap text-subtitle-1 font-weight-bold" variant="tonal">
                    <span>Conditions</span>

                    <v-tooltip text="Add Condition">
                        <template v-slot:activator="{ props: addConditionTooltipProps }">
                            <v-icon class="px-4" v-bind="addConditionTooltipProps" @click="addCondition">mdi-plus</v-icon>
                        </template>
                    </v-tooltip>
                </v-card>
            </v-col>
            <v-col class="dt-column pa-0" cols="12" lg="5">
                <v-card class="py-2 px-4 w-100 h-100 text-wrap text-subtitle-1 font-weight-bold" variant="tonal">
                    <span>Actions</span>

                    <v-tooltip text="Add Action">
                        <template v-slot:activator="{ props: addActionTooltipProps }">
                            <v-icon class="px-4" v-bind="addActionTooltipProps" @click="addAction">mdi-plus</v-icon>
                        </template>
                    </v-tooltip>
                </v-card>
            </v-col>
        </v-row>
        <v-row>
            <v-col class="dt-column pa-0" cols="12" lg="2">
                <v-sheet>
                    <RuleGroupName :ruleGroup="this.decisionTable" />
                </v-sheet>
            </v-col>
            <v-col class="dt-column dt-column-scroll pa-2" cols="12" lg="5">
                <v-sheet class="dt-conditions-scroll" @scroll="scrollSyncConditions">
                    <RuleGroupCondition v-for="(condition, i) in this.decisionTable.conditions" :key="i" :index="i" :condition="condition" :ruleGroup="this.decisionTable" :dataModelAttributes="dataModelAttributes" />
                </v-sheet>
            </v-col>
            <v-col class="dt-column dt-column-scroll pa-2" cols="12" lg="5">
                <v-sheet class="dt-actions-scroll" @scroll="scrollSyncActions">
                    <RuleGroupAction v-for="(action, i) in this.decisionTable.actions" :key="i" :index="i" :action="action" :ruleGroup="this.decisionTable" :dataModelAttributes="dataModelAttributes" :sourceName="sourceName" />
                </v-sheet>
            </v-col>
        </v-row>
        <v-row>
            <v-col class="dt-column pa-0" cols="12" lg="2">
                <v-card class="pt-2 pb-4 px-4 w-100 h-100 text-wrap text-subtitle-1 font-weight-bold" variant="tonal">
                    <span>Rules</span>

                    <v-tooltip text="Add Rule">
                        <template v-slot:activator="{ props: addRuleTooltipProps }">
                            <v-icon class="px-4" v-bind="addRuleTooltipProps" @click="addRule">mdi-plus</v-icon>
                        </template>
                    </v-tooltip>
                </v-card>
            </v-col>
            <v-col class="dt-column pa-0" cols="12" lg="5" style="border: none">
                <v-card class="py-2 px-4 w-100 h-75 text-wrap text-subtitle-1 font-weight-bold" variant="tonal"></v-card>
            </v-col>
            <v-col class="dt-column no-border pa-0" cols="12" lg="5" style="border-bottom: none">
                <v-card class="py-2 px-4 w-100 h-75 text-wrap text-subtitle-1 font-weight-bold" variant="tonal"></v-card>
            </v-col>
        </v-row>
        <draggable v-model="decisionTable.rules" :itemKey="'id'" tag="ul" :animation="200">
            <template #item="{ element, index }">
                <v-row :key="element.id">
                    <v-col class="dt-column pa-0" cols="12" lg="2">
                        <v-sheet>
                            <RuleName :index="index" :rule="element" :ruleGroup="decisionTable" />
                        </v-sheet>
                    </v-col>
                    <v-col class="dt-column dt-column-scroll pa-2" cols="12" lg="5">
                        <v-sheet class="dt-conditions-scroll-with">
                            <RuleCondition v-for="(condition, i) in element.conditions" :key="i" :index="i" :condition="condition" :ruleGroup="decisionTable" :dataModelAttributes="dataModelAttributes"/>
                        </v-sheet>
                    </v-col>
                    <v-col class="dt-column dt-column-scroll pa-2" cols="12" lg="5">
                        <div class="dt-actions-scroll-with">
                            <RuleAction v-for="(action, i) in element.actions" :key="i" :index="i" :action="action" :ruleGroup="decisionTable" :dataModelAttributes="dataModelAttributes"/>
                        </div>
                    </v-col>
                </v-row>
            </template>
        </draggable>
    </v-container>
</v-card>
</template>

<script>
import RuleGroupName from '@/components/DecisionTables/RuleGroupName';
import RuleGroupCondition from '@/components/DecisionTables/RuleGroupCondition';
import RuleGroupAction from '@/components/DecisionTables/RuleGroupAction';
import RuleName from '@/components/DecisionTables/RuleName';
import RuleCondition from '@/components/DecisionTables/RuleCondition';
import RuleAction from '@/components/DecisionTables/RuleAction';
import draggable from 'vuedraggable';

export default {
    name: 'DecisionTable',
    components: {
        RuleGroupName,
        RuleGroupCondition,
        RuleGroupAction,
        RuleName,
        RuleCondition,
        RuleAction,
        draggable
    },
    props: {
        decisionTable: Object,
        dataModelAttributes: Array,
        sourceName: String
    },
    methods: {
        scrollSyncConditions(event) {
            const conditions = document.querySelectorAll('.dt-conditions-scroll-with');
            conditions.forEach((c) => {
                c.scrollTo({
                    left: event.target.scrollLeft,
                });
            });
        },
        scrollSyncActions(event) {
            const actions = document.querySelectorAll('.dt-actions-scroll-with');
            actions.forEach((a) => {
                a.scrollTo({
                    left: event.target.scrollLeft,
                });
            });
        },
        addRule() {
            const ruleGroup = this.decisionTable;

            // How many existing conditions & actions?
            const numConditions = ruleGroup.conditions.length;
            const numActions = ruleGroup.actions.length;

            // New rule shell
            const newRule = {
                name: '',
                conditions: [],
                actions: [],
                comments: ''
            };

            // Add placeholder conditions
            for (let i = 0; i < numConditions; i++) {
                newRule.conditions.push({
                    operator: '',
                    value: ''
                });
            }

            // Add placeholder actions
            for (let i = 0; i < numActions; i++) {
                newRule.actions.push({
                    operator: '',
                    value: ''
                });
            }

            // Add new rule
            this.decisionTable.rules.push(newRule);
        },
        addCondition() {
            const ruleGroup = this.decisionTable;
            ruleGroup.conditions.push({
                entity: '',
                attribute: ''
            });

            for (const rule of ruleGroup.rules) {
                rule.conditions.push({
                    operator: '',
                    value: ''
                });
            }
        },
        addAction() {
            const ruleGroup = this.decisionTable;
            ruleGroup.actions.push({
                entity: '',
                attribute: ''
            });

            for (const rule of ruleGroup.rules) {
                rule.actions.push({
                    operator: '',
                    value: ''
                });
            }
        },
    }
}
</script>

<style lang="scss" scoped>
.dt-column {
    border: 1px solid;
}

.dt-column-scroll {
    white-space: nowrap;
    display: inline-flex;

    .dt-conditions-scroll,
    .dt-actions-scroll {
        overflow-x: auto;
        transform: rotateX(180deg);
        -ms-transform: rotateX(180deg);
        -webkit-transform: rotateX(180deg);

        div {
            transform: rotateX(180deg);
            -ms-transform: rotateX(180deg);
            -webkit-transform: rotateX(180deg);
        }
    }

    .dt-conditions-scroll-with,
    .dt-actions-scroll-with {
        overflow-x: hidden;
    }
}

@media (max-width: 1280px) {
    .v-col-lg-2 {
        flex: 0 0 16.6666666667%;
        max-width: 16.6666666667%;
    }

    .v-col-lg-5 {
        flex: 0 0 41.6666666667%;
        max-width: 41.6666666667%;
    }
}
</style>