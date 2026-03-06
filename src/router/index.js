import { createRouter, createWebHistory } from "vue-router";

import Main from "@/views/Main";
import Home from "@/views/Home";
import DataStores from "@/views/DataStores";
import Designer from "@/views/Designer";
import Documentation from "@/views/Documentation";
import Personas from "@/views/Personas";
import Dashboards from "@/views/Dashboards";
import Login from "@/views/Login";
import Settings from "@/views/Settings.vue";
import store from "@/store/index";
import Help from "@/views/Help.vue";

const routes = [
  {
    path: "/",
    component: Main,
    meta: { requiresAuth: true },
    children: [
      {
        path: "",
        name: "home",
        component: Home,
        meta: { requiresAuth: true }
      },
      {
        path: "datastores",
        name: "datastores",
        component: DataStores,
        meta: { requiresAuth: true, requiresProject: true }
      },
      {
        path: "designer",
        name: "designer",
        component: Designer,
        meta: { requiresAuth: true, requiresProject: true }
      },
      {
        path: "documentation",
        name: "documentation",
        component: Documentation,
        meta: { requiresAuth: true, requiresProject: true }
      },
      {
        path: "personas",
        name: "personas",
        component: Personas,
        meta: { requiresAuth: true, requiresProject: true, requiresAI: true }
      },
      {
        path: "dashboards",
        name: "dashboards",
        component: Dashboards,
        meta: { requiresAuth: true, requiresProject: true }
      }
    ]
  },
  {
    path: "/login",
    name: "login",
    component: Login,
    meta: { requiresAuth: false }
  },
  {
    path: "/settings",
    name: "settings",
    component: Settings,
    meta: { requiresAuth: true }
  },
  {
    path: "/help",
    name: "Help",
    component: Help,
    meta: { requiresAuth: true }
  }

];

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),
  routes,
});

// Implement the navigation guard
router.beforeEach((to, from, next) => {
  const isAuthenticated = store.state.isAuthenticated;
  const hasProject = !!store.state.projectName;
  const aiEnabled = store.state.envParameters?.enableGenAI || false;

  if (to.meta.requiresAuth && !isAuthenticated) {
    // Redirect to the login page if not authenticated
    next({ path: '/login' });
  } else if (to.meta.requiresProject && !hasProject) {
    // Redirect to home if project is required but not loaded
    next({ path: '/' });
  } else if (to.meta.requiresAI && !aiEnabled) {
    // Redirect to home if AI features are required but not enabled
    next({ path: '/' });
  } else {
    // Proceed as normal
    next();
  }
});

export default router;
