import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../store/auth'
// Only the login screen and the app frame load up front. Every page is loaded when you open it,
// so a refresh loads just the page you are on (its files + its own API call), not every page of the app.
import AuthView from '../views/Auth.vue'
import AppLayoutView from '../views/AppLayout.vue'
const ForgotPasswordView = () => import('../views/ForgotPassword.vue')
const VerifyEmailView = () => import('../views/VerifyEmail.vue')
const ChatView = () => import('../views/Chat.vue')
const MapsView = () => import('../views/Maps.vue')
const HistoryView = () => import('../views/History.vue')
const LibraryView = () => import('../views/Library.vue')
const ProjectsView = () => import('../views/Projects.vue')
const ProjectDetailView = () => import('../views/ProjectDetail.vue')
const SettingsView = () => import('../views/Settings.vue')

const routes = [
  { path: '/', redirect: '/chat' },
  { path: '/login', component: AuthView, meta: { guest: true } },
  { path: '/register', component: AuthView, meta: { guest: true } },
  { path: '/forgot-password', component: ForgotPasswordView, meta: { guest: true } },
  // forgot + reset password is ONE page; the email link (/verify-email?token=…) opens its 2nd step
  { path: '/reset-password/:token?', component: ForgotPasswordView },
  // email-verification link (token style). Reset-password links use /forgetpassword/{token}
  { path: '/verify-email', component: VerifyEmailView },
  // email verification: after sign-up, and the link from the verification email
  { path: '/verify-account', component: VerifyEmailView },
  { path: '/email/verify/:id/:hash', component: VerifyEmailView },
  // the backend email link: http://<your-ip>:5173/forgetpassword/{token}
  { path: '/forgetpassword/:token', component: ForgotPasswordView },
  { path: '/forgot-password/:token', component: ForgotPasswordView },
  {
    path: '/', component: AppLayoutView, meta: { auth: true },
    children: [
      { path: 'chat/:id?', component: ChatView },
      { path: 'explore/maps', component: MapsView },
      { path: 'history', component: HistoryView },
      { path: 'library', component: LibraryView },
      { path: 'projects', component: ProjectsView },
      { path: 'projects/:id', component: ProjectDetailView },
      { path: 'settings', component: SettingsView }
    ]
  },
  { path: '/:p(.*)*', redirect: '/chat' }
]
const router = createRouter({ history: createWebHistory(), routes })
router.beforeEach(to => {
  const auth = useAuth()
  if (to.matched.some(r => r.meta.auth) && !auth.isLoggedIn) return '/login'
  if (to.meta.guest && auth.isLoggedIn) return '/chat'
})
export default router
