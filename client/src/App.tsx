import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Check, ChevronDown, CircleUserRound,
  ClipboardList, Facebook, Heart, Instagram, Link2, Linkedin, LoaderCircle, LockKeyhole, Mail, Menu, MessageCircle, Minus, Music2, PackageCheck, Plus,
  Search, Send, ShieldCheck, ShoppingBag, Sparkles, Truck, Twitter, X, Youtube,
} from 'lucide-react'
import AdminDashboard from './AdminDashboard'
import brandMark from './assets/Logo-mark.png'
import { api, money } from './api'
import type { AboutSection, Category, ContactInfo, Product, SocialLink, StoreOrder, StoreSettings, User } from './api'
import { getSupabaseClient } from './supabase'
import './App.css'

type Language = 'en' | 'ar'
type AuthView = 'login' | 'register' | 'forgot' | 'reset'
type AuthDestination = 'orders' | 'wishlist' | null
interface CartEntry { product: Product; quantity: number }

async function exchangeSupabaseSession(accessToken: string): Promise<User> {
  const supabase = getSupabaseClient()
  try {
    const result = await api<{ user: User }>('/auth/supabase', {
      method: 'POST',
      body: JSON.stringify({ accessToken }),
    })
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) console.error('Could not clear the temporary Supabase session after sign-in.', error)
    }
    return result.user
  } catch (error) {
    if (supabase) {
      const { error: clearError } = await supabase.auth.signOut({ scope: 'local' })
      if (clearError) console.error('Could not clear the temporary Supabase session after failed sign-in.', clearError)
    }
    throw error
  }
}

const copy = {
  en: {
    announcement: 'Complimentary delivery on orders over EGP 5,000',
    story: 'CRAFTED WITH CLARITY',
    search: 'Find something beautiful…',
    collection: 'THE COLLECTION',
    title: 'Objects that bring light home.',
    intro: 'Egyptian glassmaking, considered in every detail. Pieces to live with, love, and keep.',
    explore: 'Explore the collection',
    about: 'Our story',
    contact: 'Visit & connect',
    all: 'All pieces',
    curated: 'Made for a more considered home',
    details: 'Thoughtful forms. Honest materials. Everyday objects, made to last.',
    storyLabel: 'A little more about us',
    contactLabel: 'We’d love to hear from you',
    add: 'Add to bag',
    added: 'Added to your bag',
    cart: 'Your bag',
    empty: 'Your bag is waiting for something lovely.',
    checkout: 'Continue to checkout',
    signin: 'Sign in to continue',
    account: 'My account',
    signout: 'Sign out',
    login: 'Welcome back',
    register: 'Create an account',
    forgotPassword: 'Forgot password?',
    resetPassword: 'Reset your password',
    newPassword: 'New password',
    confirmNewPassword: 'Confirm new password',
    sendResetLink: 'Send reset link',
    updatePassword: 'Update password',
    forgotPasswordIntro: 'Enter your email and we’ll send you a password reset link.',
    resetPasswordIntro: 'Choose a new password for your account.',
    resetLinkRequested: 'If an account exists for this email, a reset link has been sent.',
    passwordUpdated: 'Your password has been updated. Sign in with your new password.',
    passwordMismatch: 'The passwords do not match.',
    invalidResetLink: 'This password reset link is invalid or expired. Request a new one.',
    backToLogin: 'Back to sign in',
    email: 'Email address',
    loginIdentifier: 'Email address',
    password: 'Password',
    name: 'Full name',
    phone: 'Phone number',
    continue: 'Continue',
    google: 'Continue with Google',
    newCustomer: 'New here?',
    existingCustomer: 'Already have an account?',
    verifyEmail: 'Check your email to confirm your account before signing in.',
    resendConfirmation: 'Resend confirmation email',
    sendingConfirmation: 'Sending confirmation email…',
    confirmationRequested: 'If this address still needs confirmation, an email has been requested.',
    checkoutTitle: 'Delivery details',
    governorate: 'Governorate',
    cairo: 'Cairo',
    giza: 'Giza',
    city: 'City / district',
    street: 'Street address',
    building: 'Building / apartment',
    payment: 'Payment method',
    card: 'Credit / debit card',
    cardPaymentNote: 'Paymob · Visa / Mastercard',
    wallet: 'Mobile wallet',
    walletPaymentNote: 'Paymob secure wallet checkout',
    cod: 'Cash on delivery',
    placeOrder: 'Place order',
    subtotal: 'Subtotal',
    delivery: 'Delivery',
    total: 'Total',
    orderPlaced: 'Your order has been placed',
    paymentChecking: 'Loading your order',
    paymentPending: 'Your order is awaiting payment',
    paymentPaid: 'Payment confirmed',
    paymentFailed: 'Payment was not confirmed',
    paymentUnavailable: 'Order details unavailable',
    paymentPendingInstructions: 'Continue to Paymob to complete your payment. Your order will update after Paymob confirms the transaction.',
    payByCard: 'Continue to Paymob',
    checkPayment: 'Refresh payment status',
    retryPayment: 'Retry payment',
    returnStore: 'Return to store',
    orderReference: 'Order reference',
    orderTotal: 'Order total',
    track: 'Track your orders',
    wishlist: 'Wishlist',
    wishlistEmpty: 'Your wishlist is waiting for something lovely.',
    detail: 'Product details',
    viewDetails: 'View details',
    saveToWishlist: 'Save to wishlist',
    removeFromWishlist: 'Remove from wishlist',
    savedToWishlist: 'Saved to your wishlist',
    removedFromWishlist: 'Removed from your wishlist',
    wishlistLoadError: 'Could not load your wishlist.',
    wishlistUpdateError: 'Could not update your wishlist.',
    inStock: 'In stock',
    outOfStock: 'Out of stock',
    orderItems: 'Items',
    signedIn: 'Signed in successfully',
    menu: 'Open menu',
    viewAll: 'View all',
  },
  ar: {
    announcement: 'توصيل مجاني للطلبات فوق ٥٬٠٠٠ جنيه',
    story: 'صُنعت بعناية ووضوح',
    search: 'ابحث عن قطعة مميزة…',
    collection: 'المجموعة',
    title: 'قطعٌ تنشر الضوء في منزلك.',
    intro: 'صناعة زجاج مصرية، بعناية في كل تفصيلة. قطع صُممت لتدوم.',
    explore: 'اكتشف المجموعة',
    about: 'حكايتنا',
    contact: 'تواصل معنا',
    all: 'كل القطع',
    curated: 'لمنزل أكثر أناقة',
    details: 'تصاميم مدروسة. خامات أصيلة. تفاصيل يومية تدوم.',
    storyLabel: 'حكايتنا باختصار',
    contactLabel: 'يسعدنا تواصلكم معنا',
    add: 'أضف إلى حقيبتك',
    added: 'أُضيفت إلى حقيبتك',
    cart: 'حقيبة التسوق',
    empty: 'حقيبتك بانتظار قطعة جميلة.',
    checkout: 'تابع إلى الدفع',
    signin: 'سجّل الدخول للمتابعة',
    account: 'حسابي',
    signout: 'تسجيل الخروج',
    login: 'مرحباً بعودتك',
    register: 'إنشاء حساب جديد',
    forgotPassword: 'هل نسيت كلمة المرور؟',
    resetPassword: 'إعادة تعيين كلمة المرور',
    newPassword: 'كلمة المرور الجديدة',
    confirmNewPassword: 'تأكيد كلمة المرور الجديدة',
    sendResetLink: 'إرسال رابط إعادة التعيين',
    updatePassword: 'تحديث كلمة المرور',
    forgotPasswordIntro: 'أدخل بريدك الإلكتروني لنرسل إليك رابط إعادة تعيين كلمة المرور.',
    resetPasswordIntro: 'اختر كلمة مرور جديدة لحسابك.',
    resetLinkRequested: 'إذا كان هناك حساب بهذا البريد، فقد أرسلنا رابط إعادة التعيين.',
    passwordUpdated: 'تم تحديث كلمة المرور. سجّل الدخول باستخدام كلمة المرور الجديدة.',
    passwordMismatch: 'كلمتا المرور غير متطابقتين.',
    invalidResetLink: 'رابط إعادة التعيين غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.',
    backToLogin: 'العودة إلى تسجيل الدخول',
    email: 'البريد الإلكتروني',
    loginIdentifier: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    name: 'الاسم الكامل',
    phone: 'رقم الهاتف',
    continue: 'متابعة',
    google: 'المتابعة باستخدام Google',
    newCustomer: 'عميل جديد؟',
    existingCustomer: 'لديك حساب بالفعل؟',
    verifyEmail: 'تحقق من بريدك الإلكتروني لتأكيد حسابك قبل تسجيل الدخول.',
    resendConfirmation: 'إعادة إرسال رسالة التأكيد',
    sendingConfirmation: 'جارٍ إرسال رسالة التأكيد…',
    confirmationRequested: 'إذا كان هذا البريد يحتاج إلى تأكيد، فقد طُلب إرسال رسالة جديدة.',
    checkoutTitle: 'تفاصيل التوصيل',
    governorate: 'المحافظة',
    cairo: 'القاهرة',
    giza: 'الجيزة',
    city: 'المدينة / المنطقة',
    street: 'عنوان الشارع',
    building: 'المبنى / الشقة',
    payment: 'طريقة الدفع',
    card: 'بطاقة ائتمان أو خصم',
    cardPaymentNote: 'Paymob · Visa / Mastercard',
    wallet: 'محفظة إلكترونية',
    walletPaymentNote: 'دفع آمن عبر محفظة Paymob',
    cod: 'الدفع عند الاستلام',
    placeOrder: 'تأكيد الطلب',
    subtotal: 'المجموع الفرعي',
    delivery: 'التوصيل',
    total: 'الإجمالي',
    orderPlaced: 'تم تسجيل طلبك بنجاح',
    paymentChecking: 'جارٍ تحميل الطلب',
    paymentPending: 'طلبك بانتظار الدفع',
    paymentPaid: 'تم تأكيد الدفع',
    paymentFailed: 'لم يتم تأكيد الدفع',
    paymentUnavailable: 'تعذر تحميل تفاصيل الطلب',
    paymentPendingInstructions: 'تابع إلى Paymob لإكمال الدفع. ستتحدث حالة الطلب بعد تأكيد Paymob للمعاملة.',
    payByCard: 'متابعة إلى Paymob',
    checkPayment: 'تحديث حالة الدفع',
    retryPayment: 'إعادة محاولة الدفع',
    returnStore: 'العودة إلى المتجر',
    orderReference: 'رقم الطلب',
    orderTotal: 'إجمالي الطلب',
    track: 'تتبع طلباتك',
    wishlist: 'قائمة الأمنيات',
    wishlistEmpty: 'قائمة أمنياتك بانتظار قطع جميلة.',
    detail: 'تفاصيل المنتج',
    viewDetails: 'عرض التفاصيل',
    saveToWishlist: 'أضف إلى قائمة الأمنيات',
    removeFromWishlist: 'إزالة من قائمة الأمنيات',
    savedToWishlist: 'أُضيف إلى قائمة أمنياتك',
    removedFromWishlist: 'أُزيل من قائمة أمنياتك',
    wishlistLoadError: 'تعذر تحميل قائمة الأمنيات.',
    wishlistUpdateError: 'تعذر تحديث قائمة الأمنيات.',
    inStock: 'متوفر',
    outOfStock: 'غير متوفر',
    orderItems: 'المنتجات',
    signedIn: 'تم تسجيل الدخول بنجاح',
    menu: 'فتح القائمة',
    viewAll: 'عرض الكل',
  },
}

function App() {
  const [language, setLanguage] = useState<Language>('en')
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [authView, setAuthView] = useState<AuthView | null>(null)
  const [authDestination, setAuthDestination] = useState<AuthDestination>(null)
  const [accountOpen, setAccountOpen] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [wishlistOpen, setWishlistOpen] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [wishlist, setWishlist] = useState<Product[]>([])
  const [mobileMenu, setMobileMenu] = useState(false)
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [about, setAbout] = useState<AboutSection[]>([])
  const [contact, setContact] = useState<ContactInfo | null>(null)
  const [social, setSocial] = useState<SocialLink[]>([])
  const [settings, setSettings] = useState<StoreSettings | null>(null)
  const [cart, setCart] = useState<CartEntry[]>([])
  const [deliveryGovernorate, setDeliveryGovernorate] = useState<'CAIRO' | 'GIZA'>('CAIRO')
  const [toast, setToast] = useState('')
  const [checkout, setCheckout] = useState(false)
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [orderNotice, setOrderNotice] = useState('')
  const t = copy[language]
  const isArabic = language === 'ar'
  const path = window.location.pathname

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = isArabic ? 'rtl' : 'ltr'
  }, [language, isArabic])

  useEffect(() => {
    try {
      const saved = localStorage.getItem('bassem-cart')
      if (saved) setCart(JSON.parse(saved) as CartEntry[])
    } catch { localStorage.removeItem('bassem-cart') }
    void api<{ categories: Category[] }>('/categories').then((result) => setCategories(result.categories)).catch(() => undefined)
    void api<{ sections: AboutSection[] }>('/content/about').then((result) => setAbout(result.sections)).catch(() => undefined)
    void api<{ contact: ContactInfo | null }>('/content/contact').then((result) => setContact(result.contact)).catch(() => undefined)
    void api<{ links: SocialLink[] }>('/content/social').then((result) => setSocial(result.links)).catch(() => undefined)
    void api<{ settings: StoreSettings | null }>('/storefront/settings').then((result) => setSettings(result.settings)).catch(() => undefined)
    let active = true
    const initializeAuth = async () => {
      try {
        const callbackUrl = new URL(window.location.href)
        if (callbackUrl.pathname === '/auth/callback') {
          const hashParams = new URLSearchParams(callbackUrl.hash.slice(1))
          const errorCode = callbackUrl.searchParams.get('error_code') ||
            callbackUrl.searchParams.get('error') ||
            hashParams.get('error_code') ||
            hashParams.get('error')
          const errorDescription = callbackUrl.searchParams.get('error_description') ||
            hashParams.get('error_description')
          if (errorCode || errorDescription) {
            const callbackType = callbackUrl.searchParams.get('type')
            const isPasswordReset = callbackUrl.searchParams.get('flow') === 'recovery' ||
              callbackType === 'recovery'
            const isEmailConfirmation = callbackUrl.searchParams.has('token_hash') || callbackType === 'email'
            const reason = errorDescription || errorCode
            const hint = /redirect/i.test(`${errorCode || ''} ${errorDescription || ''}`)
              ? ' Check the Supabase redirect allow list and OAuth callback URLs.'
              : ''
            const action = isPasswordReset ? 'Password reset' : isEmailConfirmation ? 'Email confirmation' : 'Google sign-in'
            throw new Error(`${action} failed: ${reason}${hint}`)
          }
        }

        const supabase = getSupabaseClient()
        const isAuthCallback = callbackUrl.pathname === '/auth/callback'
        const callbackType = callbackUrl.searchParams.get('type')
        const tokenHash = isAuthCallback ? callbackUrl.searchParams.get('token_hash') : null
        const callbackCode = isAuthCallback ? callbackUrl.searchParams.get('code') : null
        const isPasswordReset = isAuthCallback && (
          callbackUrl.searchParams.get('flow') === 'recovery' || callbackType === 'recovery'
        )
        let recoveryCallbackVerified = false
        if (supabase) {
          if (tokenHash) {
            if (callbackType !== 'email' && callbackType !== 'recovery') {
              throw new Error('This email link is invalid.')
            }
            const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: callbackType })
            if (error) {
              const action = callbackType === 'recovery' ? 'Password reset' : 'Email confirmation'
              throw new Error(`${action} failed: ${error.message}`)
            }
            recoveryCallbackVerified = callbackType === 'recovery'
          } else if (callbackCode) {
            const { data, error } = await supabase.auth.exchangeCodeForSession(callbackCode)
            if (error) throw new Error(`Authentication callback failed: ${error.message}`)
            recoveryCallbackVerified = isPasswordReset && Boolean(data.session)
          }
          const { data, error } = await supabase.auth.getSession()
          if (error) throw error
          if (isPasswordReset) {
            if (!data.session || !recoveryCallbackVerified) throw new Error(copy.en.invalidResetLink)
            if (!active) return
            setAuthView('reset')
            window.history.replaceState({}, '', '/')
            return
          }
          if (data.session) {
            const signedIn = await exchangeSupabaseSession(data.session.access_token)
            if (!active) return
            setUser(signedIn)
            if (callbackUrl.pathname === '/auth/callback') window.history.replaceState({}, '', '/')
            return
          }
        }

        const result = await api<{ user: User }>('/auth/me').catch(() => null)
        if (active && result) setUser(result.user)
      } catch (reason) {
        if (!active) return
        if (window.location.pathname === '/auth/callback') window.history.replaceState({}, '', '/')
        setToast(reason instanceof Error ? reason.message : 'Could not complete sign-in.')
      } finally {
        if (active) setAuthReady(true)
      }
    }
    void initializeAuth()
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    setLoadingProducts(true)
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ limit: '24' })
      if (categoryFilter) params.set('category', categoryFilter)
      if (query.trim()) params.set('search', query.trim())
      void api<{ products: Product[] }>(`/products?${params}`).then((result) => {
        if (active) setProducts(result.products)
      }).catch(() => { if (active) setProducts([]) }).finally(() => { if (active) setLoadingProducts(false) })
    }, query ? 250 : 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [categoryFilter, query])

  useEffect(() => {
    if (!user?.id) return
    let active = true
    void api<{ products: Product[] }>('/customer/wishlist')
      .then((result) => { if (active) setWishlist(result.products) })
      .catch(() => {
        if (active) {
          setToast(t.wishlistLoadError)
          window.setTimeout(() => setToast(''), 3500)
        }
      })
    return () => { active = false }
  }, [user?.id, t.wishlistLoadError])

  useEffect(() => {
    try { localStorage.setItem('bassem-cart', JSON.stringify(cart)) } catch { setToast('Could not save your bag on this device.') }
  }, [cart])

  const cartCount = cart.reduce((total, entry) => total + entry.quantity, 0)
  const subtotal = cart.reduce((total, entry) => total + Number(entry.product.price) * entry.quantity, 0)
  const deliveryFee = subtotal >= (settings?.freeDeliveryAbove == null ? Number.POSITIVE_INFINITY : Number(settings.freeDeliveryAbove))
    ? 0
    : Number(deliveryGovernorate === 'CAIRO' ? settings?.deliveryFeeCairo ?? 75 : settings?.deliveryFeeGiza ?? 85)
  const total = subtotal + deliveryFee

  function addToCart(product: Product) {
    setCart((current) => {
      const existing = current.find((entry) => entry.product.id === product.id)
      if (existing) return current.map((entry) => entry.product.id === product.id ? { ...entry, quantity: Math.min(entry.quantity + 1, product.stock) } : entry)
      return [...current, { product, quantity: 1 }]
    })
    setToast(t.added)
    window.setTimeout(() => setToast(''), 2200)
  }

  function setQuantity(productId: string, quantity: number) {
    setCart((current) => current.map((entry) => entry.product.id === productId
      ? { ...entry, quantity: Math.min(Math.max(0, quantity), entry.product.stock) }
      : entry).filter((entry) => entry.quantity > 0))
  }

  async function toggleWishlist(product: Product) {
    if (!user) {
      setAuthView('login')
      return
    }
    const saved = wishlist.some((item) => item.id === product.id)
    try {
      if (saved) {
        await api(`/customer/wishlist/${encodeURIComponent(product.id)}`, { method: 'DELETE' })
        setWishlist((current) => current.filter((item) => item.id !== product.id))
        setToast(t.removedFromWishlist)
      } else {
        await api('/customer/wishlist', { method: 'POST', body: JSON.stringify({ productId: product.id }) })
        setWishlist((current) => current.some((item) => item.id === product.id) ? current : [product, ...current])
        setToast(t.savedToWishlist)
      }
    } catch {
      setToast(t.wishlistUpdateError)
    }
    window.setTimeout(() => setToast(''), 2500)
  }

  function openCustomerPanel(destination: Exclude<AuthDestination, null>) {
    setMobileMenu(false)
    if (!user) {
      setAuthDestination(destination)
      setAuthView('login')
    } else if (destination === 'orders') {
      setAccountOpen(true)
    } else {
      setWishlistOpen(true)
    }
  }

  async function signOut() {
    try { await api('/auth/logout', { method: 'POST' }) } finally {
      setUser(null)
      setWishlist([])
      setAccountOpen(false)
      setWishlistOpen(false)
      window.location.assign('/')
    }
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const governorate = String(form.get('governorate'))
    try {
      const result = await api<{ order: StoreOrder; payment?: { redirectUrl: string } }>('/customer/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map(({ product, quantity }) => ({ productId: product.id, quantity })),
          paymentMethod: String(form.get('paymentMethod')),
          address: {
            governorate,
            city: String(form.get('city')),
            street: String(form.get('street')),
            building: String(form.get('building') || ''),
            phone: String(form.get('phone')),
          },
        }),
      })
      if (result.payment?.redirectUrl) {
        try {
          localStorage.removeItem('bassem-cart')
        } catch {
          console.error('Could not clear the saved cart after placing an order.')
        }
        setCart([])
        window.location.assign(result.payment.redirectUrl)
        return
      }
      setCart([])
      setCheckout(false)
      setCartOpen(false)
      setOrderNotice(`${t.orderPlaced} · ${result.order.orderNumber}`)
      window.setTimeout(() => setOrderNotice(''), 7000)
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Your order could not be placed.')
      window.setTimeout(() => setToast(''), 4500)
    }
  }

  if (path.startsWith('/admin')) {
    if (!authReady) return <div className="page-loading" dir={isArabic ? 'rtl' : 'ltr'}><LoaderCircle className="spin" />{isArabic ? 'جارٍ تحميل جلسة الدخول…' : 'Loading your session…'}</div>
    if (user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN')) return <AdminDashboard user={user} language={language} onLanguageChange={setLanguage} onLogout={() => void signOut()} />
    return <main className="admin-gate" dir={isArabic ? 'rtl' : 'ltr'}><a className="wordmark" href="/"><img className="brand-mark-image" src={brandMark} alt="" /><span className="brand-name">BASSEM <b>GLASS</b><small>EGYPT</small></span></a><button type="button" className="language-toggle admin-gate-language" onClick={() => setLanguage(isArabic ? 'en' : 'ar')} aria-label={isArabic ? 'تغيير اللغة' : 'Change language'}>{isArabic ? 'English' : 'العربية'}</button><ShieldCheck className="gate-icon" size={35} /><div className="eyebrow">{isArabic ? 'إدارة المتجر' : 'STORE MANAGEMENT'}</div><h1>{isArabic ? 'بوابة المسؤول' : 'Administrator portal'}</h1><p>{isArabic ? 'سجّل الدخول بحساب مسؤول مخوّل لإدارة متجرك.' : 'Sign in with an authorized administrator account to manage your store.'}</p><button className="button button-dark" onClick={() => setAuthView('login')}>{isArabic ? 'تسجيل الدخول إلى لوحة الإدارة' : 'Sign in to admin'}</button>{user && <button className="gate-signout" onClick={() => void signOut()}>{isArabic ? 'تسجيل الخروج من حساب العميل' : 'Sign out of customer account'}</button>}<a className="gate-home" href="/">{isArabic ? 'العودة إلى المتجر' : 'Return to storefront'}</a>{authView && <AuthModal view={authView} setView={setAuthView} language={language} onSuccess={(signedIn) => { setUser(signedIn); setAuthView(null) }} />}</main>
  }

  if (path === '/payment' || path === '/payment/return') {
    return <PaymentReturn orderNumber={new URLSearchParams(window.location.search).get('order') || ''} language={language} />
  }

  return (
    <div className="store-app" dir={isArabic ? 'rtl' : 'ltr'}>
      <div className="announcement"><Sparkles size={13} /><span>{t.announcement}</span><span className="announcement-link">{t.story}</span></div>
      <header className="site-header">
        <button className="mobile-menu-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label={t.menu}><Menu size={21} /></button>
        <a className="wordmark" href="/" aria-label="Bassem Glass home"><img className="brand-mark-image" src={brandMark} alt="" /><span className="brand-name">BASSEM <b>GLASS</b><small>EGYPT</small></span></a>
        <nav className={`main-nav ${mobileMenu ? 'mobile-open' : ''}`} aria-label="Main navigation">
          <details className="category-nav-menu">
            <summary>{t.collection}<ChevronDown size={13} /></summary>
            <div className="nav-category-dropdown">
              <a href="#collection" onClick={() => { setCategoryFilter(''); setMobileMenu(false) }}>{t.all}</a>
              {categories.map((category) => <a href="#collection" key={category.id} onClick={() => { setCategoryFilter(category.slug); setMobileMenu(false) }}>{isArabic ? category.nameAr : category.nameEn}<ArrowUpRight size={13} /></a>)}
            </div>
          </details>
          <a href="#about" onClick={() => setMobileMenu(false)}>{t.about}</a>
          <a href="#contact" onClick={() => setMobileMenu(false)}>{t.contact}</a>
          <button type="button" onClick={() => openCustomerPanel('orders')}><ClipboardList size={14} />{t.track}</button>
          <button type="button" onClick={() => openCustomerPanel('wishlist')}><Heart size={14} />{t.wishlist}{wishlist.length > 0 && <span className="nav-count">{wishlist.length}</span>}</button>
          {user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && <a className="admin-link" href="/admin">Admin</a>}
        </nav>
        <div className="header-actions">
          <label className="search-box"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.search} aria-label={t.search} /></label>
          <button className="language-toggle" onClick={() => setLanguage(isArabic ? 'en' : 'ar')} aria-label="Change language">{isArabic ? 'EN' : 'عربي'}</button>
          <button className="account-button" onClick={() => user ? setAccountOpen(true) : setAuthView('login')} aria-label={t.account}><CircleUserRound size={20} /><span>{user ? user.name.split(' ')[0] : t.account}</span></button>
          <button className="bag-button" onClick={() => { setCartOpen(true); setCheckout(false) }} aria-label={`${t.cart}, ${cartCount} items`}><ShoppingBag size={20} /><span>{t.cart}</span><b>{cartCount}</b></button>
        </div>
      </header>
      {categoryFilter && <div className="active-category">{categories.find((category) => category.slug === categoryFilter)?.[isArabic ? 'nameAr' : 'nameEn']}<button onClick={() => setCategoryFilter('')} aria-label="Clear category"><X size={14} /></button></div>}

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="hero-kicker"><span />{t.story}</div>
            <h1>{t.title}</h1>
            <p>{t.intro}</p>
            <a className="hero-link" href="#collection">{t.explore}<span><ArrowLeft size={17} /></span></a>
            <div className="hero-index"><strong>01</strong><span />03</div>
          </div>
          <div className="hero-art">
            <div className="hero-image-frame">
              <img src="https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1500&q=88" alt="Warm modern living room with thoughtful, natural details" />
              <div className="hero-image-wash" />
            </div>
            <div className="hero-caption"><span className="caption-number">01 / OBJECTS</span><span>For the light in every day.</span></div>
            <div className="round-seal"><span>MADE WITH CARE</span><b>BG</b><span>MADE IN EGYPT</span></div>
          </div>
          <a className="scroll-cue" href="#collection"><ArrowDown size={16} /><span>SCROLL TO DISCOVER</span></a>
        </section>

        <section className="promise-strip">
          <div><BadgeCheck size={18} /><span>Crafted in Egypt</span></div><i />
          <div><PackageCheck size={18} /><span>Carefully packed</span></div><i />
          <div><Truck size={18} /><span>Delivery in Cairo & Giza</span></div><i />
          <div><LockKeyhole size={17} /><span>Secure checkout</span></div>
        </section>

        <section className="collection-section section-wrap" id="collection">
          <div className="section-heading">
            <div><div className="eyebrow">{t.collection} <span>·</span> 2026</div><h2>{t.curated}</h2><p>{t.details}</p></div>
            <a className="text-link" href="#about">{t.about}<ArrowUpRight size={16} /></a>
          </div>
          <div className="category-row">
            <button className={!categoryFilter ? 'selected' : ''} onClick={() => setCategoryFilter('')}>{t.all}<span>{products.length}</span></button>
            {categories.map((category) => <button className={categoryFilter === category.slug ? 'selected' : ''} key={category.id} onClick={() => setCategoryFilter(category.slug)}>{isArabic ? category.nameAr : category.nameEn}<ChevronDown size={13} /></button>)}
          </div>
          {loadingProducts ? <div className="store-loading"><LoaderCircle className="spin" />{isArabic ? 'جارٍ تحميل المجموعة…' : 'Gathering the collection…'}</div> : products.length ? (
            <div className="product-grid">
              {products.map((product, index) => <ProductCard key={product.id} product={product} index={index} language={language} addToCart={addToCart} isWishlisted={wishlist.some((item) => item.id === product.id)} toggleWishlist={() => void toggleWishlist(product)} onOpen={() => setSelectedProduct(product)} t={t} />)}
            </div>
          ) : <div className="empty-products"><span>BG</span><h3>{isArabic ? 'لا توجد منتجات في هذه المجموعة بعد' : 'A little more time in the making.'}</h3><p>{isArabic ? 'جرّب البحث في مجموعة أخرى.' : 'Try another category or check back soon.'}</p><button className="text-link" onClick={() => { setQuery(''); setCategoryFilter('') }}>{t.viewAll}<ArrowRight size={16} /></button></div>}
        </section>

        <section className="craft-section">
          <div className="craft-image"><img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=85" alt="Quiet, sunlit home with natural materials" loading="lazy" /></div>
          <div className="craft-copy"><div className="eyebrow">01 — OUR APPROACH</div><h2>{isArabic ? 'الجمال يبدأ من التفاصيل.' : 'Beauty begins in the details.'}</h2><p>{isArabic ? 'نؤمن أن الأشياء التي نختارها لمنزلنا تستحق أن تُصنع بعناية. نعمل مع حرفيين مصريين لنقدم زجاجاً ومرايا تجمع بين الجودة والهدوء.' : 'We believe the things we choose for home deserve to be made with care. We work with Egyptian makers to bring you glass and mirrors shaped with quality, intention, and quiet character.'}</p><a className="text-link" href="#about">{t.about}<ArrowUpRight size={16} /></a><span className="craft-mark">B·G</span></div>
        </section>

        {about.length > 0 && <section className="story-section section-wrap" id="about">
          <div className="story-heading"><div className="eyebrow">BASSEM GLASS</div><h2>{t.storyLabel}</h2></div>
          <div className="story-content">{about.map((section) => <article key={section.id}>{section.imageUrl && <img src={section.imageUrl} alt="" loading="lazy" />}<h3>{isArabic ? section.titleAr : section.titleEn}</h3><p>{isArabic ? section.bodyAr : section.bodyEn}</p></article>)}</div>
        </section>}

        <section className="contact-section" id="contact"><div><div className="eyebrow">A NOTE FROM US</div><h2>{t.contactLabel}</h2><p>{isArabic ? 'للاستفسارات أو لمشاركة رأيكم، نرحب دائماً برسائلكم.' : 'Questions about a piece, or something on your mind? We’re always happy to hear from you.'}</p></div><div className="contact-details">
          {contact ? <><a href={`mailto:${contact.email}`}><Mail size={17} />{contact.email}</a><a href={`tel:${contact.phone.replace(/\s+/g, '')}`}>{contact.phone}</a><span>{isArabic ? contact.addressAr : contact.addressEn}</span><small>{isArabic ? contact.hoursAr : contact.hoursEn}</small></> : <a href="mailto:hello@example.com"><Mail size={17} />hello@example.com</a>}
        </div></section>
      </main>

      <footer className="site-footer">
        <div className="footer-main"><a className="wordmark footer-mark" href="/"><img className="brand-mark-image" src={brandMark} alt="" /><span className="brand-name">BASSEM <b>GLASS</b><small>EGYPT</small></span></a><p>{isArabic ? 'زجاج ومرايا مصرية، صُنعت بعناية لتدوم.' : 'Egyptian glass and mirrors, crafted with care and made to be kept.'}</p><div className="footer-socials">{social.map((link) => <a href={link.url} key={link.id} target="_blank" rel="noreferrer" aria-label={link.label}>{link.logoUrl ? <img src={link.logoUrl} alt="" /> : <SocialIcon icon={link.icon} />}</a>)}</div></div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} Bassem Glass. Crafted in Egypt.</span><span>EGP <i /> Cairo · Giza only</span><button onClick={() => setLanguage(isArabic ? 'en' : 'ar')}>{isArabic ? 'English' : 'العربية'}</button></div>
      </footer>

      {cartOpen && <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false) }}><aside className="side-panel cart-panel">
        <div className="panel-heading"><div><div className="eyebrow">{checkout ? t.checkoutTitle : t.cart}</div><h2>{checkout ? t.checkoutTitle : `${t.cart} (${cartCount})`}</h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close bag"><X size={20} /></button></div>
        {checkout ? <form className="checkout-form" onSubmit={(event) => void placeOrder(event)}>
          <button type="button" className="back-checkout" onClick={() => setCheckout(false)}><ArrowLeft size={15} />{t.cart}</button>
          {!user && <div className="checkout-signin"><CircleUserRound size={18} /><span>{t.signin}</span><button type="button" onClick={() => setAuthView('login')}>{t.continue}</button></div>}
          <div className="checkout-group"><h3>{t.checkoutTitle}</h3><label>{t.governorate}<select name="governorate" required value={deliveryGovernorate} onChange={(event) => setDeliveryGovernorate(event.target.value as 'CAIRO' | 'GIZA')}><option value="CAIRO">{t.cairo}</option><option value="GIZA">{t.giza}</option></select></label><label>{t.city}<input name="city" required minLength={2} /></label><label>{t.street}<input name="street" required minLength={3} /></label><label>{t.building}<input name="building" /></label><label>{t.phone}<input name="phone" type="tel" required minLength={7} defaultValue={user?.phone || ''} /></label></div>
          <div className="checkout-group"><h3>{t.payment}</h3><label className="payment-choice"><input type="radio" name="paymentMethod" value="CARD" defaultChecked /><span>{t.card}</span><small>{t.cardPaymentNote}</small></label><label className="payment-choice"><input type="radio" name="paymentMethod" value="VODAFONE_CASH" /><span>{t.wallet}</span><small>{t.walletPaymentNote}</small></label><label className="payment-choice"><input type="radio" name="paymentMethod" value="CASH_ON_DELIVERY" /><span>{t.cod}</span></label></div>
          <div className="checkout-totals"><span>{t.subtotal}<b>{money(subtotal, isArabic ? 'ar-EG' : 'en-EG')}</b></span><span>{t.delivery}<b>{money(deliveryFee, isArabic ? 'ar-EG' : 'en-EG')}</b></span><strong>{t.total}<b>{money(total, isArabic ? 'ar-EG' : 'en-EG')}</b></strong></div>
          <button className="button button-dark checkout-submit" disabled={!user || !cart.length}>{user ? t.placeOrder : t.signin}<ArrowRight size={17} /></button>
          <p className="delivery-note"><Truck size={15} />{isArabic ? 'التوصيل متاح للقاهرة والجيزة فقط.' : 'Delivery is currently available only in Cairo and Giza.'}</p>
        </form> : <><div className="cart-items">{cart.map(({ product, quantity }) => <article className="cart-item" key={product.id}><img src={product.imageUrl} alt={isArabic ? product.nameAr : product.nameEn} /><div className="cart-item-info"><strong>{isArabic ? product.nameAr : product.nameEn}</strong><span>{money(product.price, isArabic ? 'ar-EG' : 'en-EG')}</span><div className="quantity-control"><button onClick={() => setQuantity(product.id, quantity - 1)} aria-label="Remove one"><Minus size={13} /></button><span>{quantity}</span><button onClick={() => setQuantity(product.id, quantity + 1)} disabled={quantity >= product.stock} aria-label="Add one"><Plus size={13} /></button></div></div><button className="remove-item" onClick={() => setQuantity(product.id, 0)} aria-label="Remove item"><X size={15} /></button></article>)}
          {!cart.length && <div className="cart-empty"><ShoppingBag size={30} /><p>{t.empty}</p><button className="text-link" onClick={() => setCartOpen(false)}>{t.explore}<ArrowRight size={15} /></button></div>}
        </div>{cart.length > 0 && <div className="cart-footer"><div className="checkout-totals"><span>{t.subtotal}<b>{money(subtotal, isArabic ? 'ar-EG' : 'en-EG')}</b></span><span>{t.delivery}<b>{money(deliveryFee, isArabic ? 'ar-EG' : 'en-EG')}</b></span><strong>{t.total}<b>{money(total, isArabic ? 'ar-EG' : 'en-EG')}</b></strong></div><button className="button button-dark checkout-submit" onClick={() => user ? setCheckout(true) : setAuthView('login')}>{user ? t.checkout : t.signin}<ArrowRight size={17} /></button><small>Secure checkout · EGP · Cairo & Giza delivery</small></div>}</>}
      </aside></div>}

      {accountOpen && user && <AccountPanel user={user} onClose={() => setAccountOpen(false)} onLogout={() => void signOut()} language={language} />}
      {wishlistOpen && user && <WishlistPanel products={wishlist} language={language} onClose={() => setWishlistOpen(false)} onRemove={(product) => void toggleWishlist(product)} onAddToCart={addToCart} onOpenProduct={(product) => { setWishlistOpen(false); setSelectedProduct(product) }} />}
      {selectedProduct && <ProductDetailsPanel product={selectedProduct} language={language} isWishlisted={wishlist.some((item) => item.id === selectedProduct.id)} onClose={() => setSelectedProduct(null)} onToggleWishlist={() => void toggleWishlist(selectedProduct)} onAddToCart={(product) => { addToCart(product); setSelectedProduct(null) }} />}
      {authView && <AuthModal view={authView} setView={(view) => {
        setAuthView(view)
        if (view === null) setAuthDestination(null)
      }} language={language} onSuccess={(signedIn) => {
        setUser(signedIn)
        setAuthView(null)
        if (authDestination === 'orders') setAccountOpen(true)
        if (authDestination === 'wishlist') setWishlistOpen(true)
        setAuthDestination(null)
        setToast(t.signedIn)
        window.setTimeout(() => setToast(''), 2500)
      }} />}
      {orderNotice && <div className="order-success"><span><Check size={18} /></span><div><strong>{t.orderPlaced}</strong><p>{orderNotice}</p></div><button onClick={() => setOrderNotice('')} aria-label="Dismiss"><X size={17} /></button></div>}
      {toast && <div className="toast-message">{toast}</div>}
    </div>
  )
}

function ProductCard({ product, index, language, addToCart, isWishlisted, toggleWishlist, onOpen, t }: {
  product: Product
  index: number
  language: Language
  addToCart: (product: Product) => void
  isWishlisted: boolean
  toggleWishlist: () => void
  onOpen: () => void
  t: typeof copy.en
}) {
  const isArabic = language === 'ar'
  return <article className="product-card" style={{ animationDelay: `${index * 55}ms` }}>
    <div className="product-image">
      <button type="button" className="product-open-details" onClick={onOpen} aria-label={`${t.viewDetails}: ${isArabic ? product.nameAr : product.nameEn}`}>
        <img src={product.imageUrl} alt={isArabic ? product.nameAr : product.nameEn} loading="lazy" />
      </button>
      <span className="product-badge">{product.isDemo ? (isArabic ? 'اختيارنا' : 'THE EDIT') : (isArabic ? 'صناعة مصرية' : 'MADE IN EGYPT')}</span>
      <button type="button" className={`wishlist-toggle ${isWishlisted ? 'is-saved' : ''}`} onClick={toggleWishlist} aria-label={`${isWishlisted ? t.removeFromWishlist : t.saveToWishlist}: ${isArabic ? product.nameAr : product.nameEn}`} aria-pressed={isWishlisted}><Heart size={17} fill={isWishlisted ? 'currentColor' : 'none'} /></button>
      <button type="button" className="product-add" disabled={product.stock < 1} onClick={() => addToCart(product)} aria-label={`${t.add}: ${isArabic ? product.nameAr : product.nameEn}`}><Plus size={19} /></button>
    </div>
    <div className="product-info">
      <div>
        <button type="button" className="product-title-button" onClick={onOpen}>{isArabic ? product.nameAr : product.nameEn}</button>
        <span>{isArabic ? product.category?.nameAr : product.category?.nameEn}</span>
      </div>
      <div className="product-price"><strong>{money(product.price, isArabic ? 'ar-EG' : 'en-EG')}</strong>{Number(product.compareAtPrice) > Number(product.price) && <del>{money(product.compareAtPrice!, isArabic ? 'ar-EG' : 'en-EG')}</del>}</div>
    </div>
  </article>
}

function AuthModal({ view, setView, language, onSuccess }: {
  view: AuthView; setView: (view: AuthView | null) => void; language: Language; onSuccess: (user: User) => void
}) {
  const t = copy[language]
  const isArabic = language === 'ar'
  const isRegister = view === 'register'
  const isLogin = view === 'login'
  const isForgot = view === 'forgot'
  const isReset = view === 'reset'
  const title = isRegister ? t.register : isForgot ? t.forgotPassword : isReset ? t.resetPassword : t.login
  const intro = isForgot ? t.forgotPasswordIntro : isReset ? t.resetPasswordIntro : (isArabic ? 'احفظ منتجاتك المفضلة وتابع طلباتك.' : 'Save your favourites and keep an eye on your orders.')
  const submitLabel = isForgot ? t.sendResetLink : isReset ? t.updatePassword : t.continue
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  function changeView(nextView: AuthView) {
    setError('')
    setNotice('')
    setView(nextView)
  }
  async function startGoogleSignIn() {
    setBusy(true)
    setError('')
    try {
      const supabase = getSupabaseClient()
      if (!supabase) throw new Error('Supabase Google sign-in is not configured.')
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      })
      if (error) throw error
      if (!data.url) throw new Error('Supabase did not return a Google sign-in URL.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start Google sign-in.')
      setBusy(false)
    }
  }
  async function resendConfirmation() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const supabase = getSupabaseClient()
      if (!supabase) throw new Error('Supabase authentication is not configured.')
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      })
      if (error) throw error
      setNotice(t.confirmationRequested)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not resend the confirmation email.')
    } finally {
      setBusy(false)
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const form = new FormData(event.currentTarget)
    try {
      const supabase = getSupabaseClient()
      if (!supabase) throw new Error('Supabase authentication is not configured.')
      const password = String(form.get('password'))
      if (isForgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(String(form.get('email')).trim(), {
          redirectTo: `${window.location.origin}/auth/callback?flow=recovery`,
        })
        if (error) throw error
        setNotice(t.resetLinkRequested)
        return
      }
      if (isReset) {
        if (password !== String(form.get('confirmPassword'))) throw new Error(t.passwordMismatch)
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
        if (signOutError) console.error('Could not clear the password recovery session after the password was updated.', signOutError)
        setView('login')
        setNotice(t.passwordUpdated)
        return
      }
      if (isRegister) {
        const { data, error } = await supabase.auth.signUp({
          email: String(form.get('email')).trim(),
          password,
          options: {
            data: {
              name: String(form.get('name')).trim(),
              phone: String(form.get('phone') || '').trim() || undefined,
            },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        })
        if (error) throw error
        if (data.session) onSuccess(await exchangeSupabaseSession(data.session.access_token))
        else setNotice(t.verifyEmail)
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: String(form.get('identifier')).trim(),
          password,
        })
        if (error) throw error
        if (!data.session) throw new Error(t.verifyEmail)
        onSuccess(await exchangeSupabaseSession(data.session.access_token))
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not complete sign-in.') } finally { setBusy(false) }
  }
  return <div className="overlay auth-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setView(null) }}><section className="auth-card" aria-labelledby="auth-title">
    <button className="auth-close" onClick={() => setView(null)} aria-label={isArabic ? 'إغلاق' : 'Close'}><X size={19} /></button>
    <a className="wordmark auth-wordmark" href="/"><img className="brand-mark-image" src={brandMark} alt="" /><span className="brand-name">BASSEM <b>GLASS</b><small>EGYPT</small></span></a>
    <div className="eyebrow">{isArabic ? 'مكانك الذي تنتمي إليه' : 'A PLACE TO CALL YOURS'}</div>
    <h2 id="auth-title">{title}</h2>
    <p className="auth-intro">{intro}</p>
    {error && <div className="form-error">{error}</div>}
    {notice && <div className="form-success">{notice}{isRegister && <button type="button" className="auth-resend" onClick={() => void resendConfirmation()} disabled={busy}>{busy ? t.sendingConfirmation : t.resendConfirmation}</button>}</div>}
    <form className="auth-form" onSubmit={(event) => void submit(event)}>
      {isRegister && <><label>{t.name}<input name="name" required minLength={2} maxLength={160} autoComplete="name" /></label><label>{t.phone}<input name="phone" type="tel" minLength={7} maxLength={32} autoComplete="tel" /></label></>}
      {!isReset && <label>{isLogin ? t.loginIdentifier : t.email}<input name={isLogin ? 'identifier' : 'email'} type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
      {(isLogin || isRegister) && <label>{t.password}<input name="password" type="password" required minLength={isRegister ? 12 : 1} maxLength={128} autoComplete={isRegister ? 'new-password' : 'current-password'} /></label>}
      {isReset && <><label>{t.newPassword}<input name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" /></label><label>{t.confirmNewPassword}<input name="confirmPassword" type="password" required minLength={12} maxLength={128} autoComplete="new-password" /></label></>}
      {isLogin && <button type="button" className="auth-forgot" onClick={() => changeView('forgot')}>{t.forgotPassword}</button>}
      <button className="button button-dark auth-submit" disabled={busy}>{busy && <LoaderCircle className="spin" size={16} />}{submitLabel}<ArrowRight size={16} /></button>
    </form>
    {(isLogin || isRegister) && <><div className="auth-divider"><span>{isArabic ? 'أو' : 'OR'}</span></div><button type="button" className="google-button" onClick={() => void startGoogleSignIn()} disabled={busy}>{busy && <LoaderCircle className="spin" size={16} />}<GoogleMark />{t.google}</button><p className="auth-switch">{isLogin ? t.newCustomer : t.existingCustomer}<button onClick={() => changeView(isLogin ? 'register' : 'login')}>{isLogin ? t.register : t.login}</button></p></>}
    {isForgot && <p className="auth-switch"><button onClick={() => changeView('login')}>{t.backToLogin}</button></p>}
  </section></div>
}

function AccountPanel({ user, onClose, onLogout, language }: { user: User; onClose: () => void; onLogout: () => void; language: Language }) {
  const [orders, setOrders] = useState<StoreOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void api<{ orders: StoreOrder[] }>('/customer/orders')
      .then((result) => { if (active) setOrders(result.orders) })
      .catch(() => { if (active) setError(language === 'ar' ? 'تعذر تحميل طلباتك.' : 'Could not load your orders.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [language])
  const isArabic = language === 'ar'
  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><aside className="side-panel account-panel">
    <div className="panel-heading"><div><div className="eyebrow">{isArabic ? 'حسابك' : 'YOUR ACCOUNT'}</div><h2>{user.name}</h2><span className="account-email">{user.email}</span></div><button className="icon-button" onClick={onClose} aria-label={isArabic ? 'إغلاق' : 'Close'}><X size={19} /></button></div>
    <div className="account-orders"><div className="card-heading"><h3>{isArabic ? 'طلباتك' : 'Your orders'}</h3><span>{orders.length}</span></div>
      {loading && <p className="empty-note">{isArabic ? 'جارٍ تحميل الطلبات…' : 'Loading orders…'}</p>}
      {error && <p className="form-error">{error}</p>}
      {!loading && !error && orders.map((order) => <article className="account-order" key={order.id}>
        <div className="account-order-summary"><strong>{order.orderNumber}</strong><span>{new Date(order.createdAt).toLocaleDateString(isArabic ? 'ar-EG' : 'en-EG')}</span><span className={`status-pill status-${order.status.toLowerCase()}`}>{localizedOrderStatus(order.status, language)}</span></div>
        <div className="account-order-total"><b>{money(order.total, isArabic ? 'ar-EG' : 'en-EG')}</b></div>
        {Boolean(order.items?.length) && <div className="account-order-items"><strong>{isArabic ? copy.ar.orderItems : copy.en.orderItems}</strong>{order.items!.map((item) => <span key={item.id}>{isArabic ? item.productNameAr : item.productNameEn} × {item.quantity}</span>)}</div>}
      </article>)}
      {!loading && !error && !orders.length && <p className="empty-note">{isArabic ? 'ستظهر طلباتك هنا بعد إتمام أول طلب.' : 'Your orders will appear here after your first checkout.'}</p>}
    </div>
    <button className="account-signout" onClick={onLogout}><ArrowLeft size={16} />{isArabic ? 'تسجيل الخروج' : 'Sign out'}</button>
  </aside></div>
}

function localizedOrderStatus(status: string, language: Language): string {
  const labels: Record<Language, Record<string, string>> = {
    en: {
      PENDING_PAYMENT: 'Awaiting payment',
      PROCESSING: 'Processing',
      SHIPPED: 'Shipped',
      DELIVERED: 'Delivered',
      CANCELLED: 'Cancelled',
      PAYMENT_FAILED: 'Payment failed',
    },
    ar: {
      PENDING_PAYMENT: 'بانتظار الدفع',
      PROCESSING: 'قيد التجهيز',
      SHIPPED: 'تم الشحن',
      DELIVERED: 'تم التوصيل',
      CANCELLED: 'ملغي',
      PAYMENT_FAILED: 'فشل الدفع',
    },
  }
  return labels[language][status] || status.replaceAll('_', ' ')
}

function WishlistPanel({ products, language, onClose, onRemove, onAddToCart, onOpenProduct }: {
  products: Product[]
  language: Language
  onClose: () => void
  onRemove: (product: Product) => void
  onAddToCart: (product: Product) => void
  onOpenProduct: (product: Product) => void
}) {
  const isArabic = language === 'ar'
  const t = copy[language]
  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><aside className="side-panel wishlist-panel">
    <div className="panel-heading"><div><div className="eyebrow">{isArabic ? 'اختياراتك المحفوظة' : 'SAVED FOR LATER'}</div><h2>{t.wishlist} ({products.length})</h2></div><button className="icon-button" onClick={onClose} aria-label={isArabic ? 'إغلاق' : 'Close'}><X size={19} /></button></div>
    {products.length ? <div className="wishlist-items">{products.map((product) => <article className="wishlist-item" key={product.id}>
      <button type="button" className="wishlist-item-image" onClick={() => onOpenProduct(product)} aria-label={`${t.viewDetails}: ${isArabic ? product.nameAr : product.nameEn}`}><img src={product.imageUrl} alt="" /></button>
      <div className="wishlist-item-info"><button type="button" className="product-title-button" onClick={() => onOpenProduct(product)}>{isArabic ? product.nameAr : product.nameEn}</button><span>{money(product.price, isArabic ? 'ar-EG' : 'en-EG')}</span><button type="button" className="wishlist-item-add" disabled={product.stock < 1} onClick={() => onAddToCart(product)}>{product.stock < 1 ? t.outOfStock : t.add}</button></div>
      <button type="button" className="remove-item" onClick={() => onRemove(product)} aria-label={`${t.removeFromWishlist}: ${isArabic ? product.nameAr : product.nameEn}`}><X size={15} /></button>
    </article>)}</div> : <div className="wishlist-empty"><Heart size={30} /><p>{t.wishlistEmpty}</p></div>}
  </aside></div>
}

function ProductDetailsPanel({ product, language, isWishlisted, onClose, onToggleWishlist, onAddToCart }: {
  product: Product
  language: Language
  isWishlisted: boolean
  onClose: () => void
  onToggleWishlist: () => void
  onAddToCart: (product: Product) => void
}) {
  const isArabic = language === 'ar'
  const t = copy[language]
  return <div className="overlay product-details-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><aside className="side-panel product-details-panel">
    <div className="panel-heading"><div><div className="eyebrow">{t.detail}</div><h2>{isArabic ? product.nameAr : product.nameEn}</h2></div><button className="icon-button" onClick={onClose} aria-label={isArabic ? 'إغلاق' : 'Close'}><X size={19} /></button></div>
    <img className="product-details-image" src={product.imageUrl} alt={isArabic ? product.nameAr : product.nameEn} />
    <div className="product-details-copy">
      <span className="product-details-category">{isArabic ? product.category?.nameAr : product.category?.nameEn}</span>
      <div className="product-details-price"><strong>{money(product.price, isArabic ? 'ar-EG' : 'en-EG')}</strong>{Number(product.compareAtPrice) > Number(product.price) && <del>{money(product.compareAtPrice!, isArabic ? 'ar-EG' : 'en-EG')}</del>}</div>
      <p>{isArabic ? product.descriptionAr : product.descriptionEn}</p>
      {product.sku && <span className="product-details-sku">SKU · {product.sku}</span>}
      <span className={`product-stock ${product.stock > 0 ? '' : 'sold-out'}`}>{product.stock > 0 ? t.inStock : t.outOfStock}</span>
      <div className="product-details-actions">
        <button type="button" className="button button-outline" onClick={onToggleWishlist}><Heart size={16} fill={isWishlisted ? 'currentColor' : 'none'} />{isWishlisted ? t.removeFromWishlist : t.saveToWishlist}</button>
        <button type="button" className="button button-dark" disabled={product.stock < 1} onClick={() => onAddToCart(product)}>{t.add}<ShoppingBag size={16} /></button>
      </div>
    </div>
  </aside></div>
}

function SocialIcon({ icon }: { icon: string }) {
  if (icon === 'instagram') return <Instagram size={16} />
  if (icon === 'facebook') return <Facebook size={16} />
  if (icon === 'youtube') return <Youtube size={16} />
  if (icon === 'linkedin') return <Linkedin size={16} />
  if (icon === 'x') return <Twitter size={16} />
  if (icon === 'tiktok') return <Music2 size={16} />
  if (icon === 'telegram') return <Send size={16} />
  if (icon === 'whatsapp') return <MessageCircle size={16} />
  return <Link2 size={16} />
}

function GoogleMark() {
  return <span className="google-mark" aria-hidden="true">G</span>
}

type PaymentState = 'checking' | 'pending' | 'paid' | 'failed' | 'unavailable'

function PaymentReturn({ orderNumber, language }: { orderNumber: string; language: Language }) {
  const [status, setStatus] = useState<PaymentState>(orderNumber ? 'checking' : 'unavailable')
  const [orderId, setOrderId] = useState('')
  const [canRetryPayment, setCanRetryPayment] = useState(false)
  const [paymentLink, setPaymentLink] = useState('')
  const [orderTotal, setOrderTotal] = useState<string | number | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [error, setError] = useState('')
  const isArabic = language === 'ar'
  const t = copy[language]

  const fetchOrder = useCallback(
    () => api<{ order: StoreOrder }>(`/customer/orders/${encodeURIComponent(orderNumber)}`),
    [orderNumber],
  )
  const applyOrder = useCallback((order: StoreOrder) => {
    setOrderId(order.id)
    setCanRetryPayment(order.status === 'PAYMENT_FAILED')
    setOrderTotal(order.total)
    setPaymentLink(order.payment?.redirectUrl || '')
    if (order.payment?.status === 'PAID') setStatus('paid')
    else if (['PAYMENT_FAILED', 'CANCELLED'].includes(order.status)) setStatus('failed')
    else setStatus('pending')
  }, [])

  useEffect(() => {
    if (!orderNumber) return
    let active = true
    let attempt = 0
    let timer = 0
    const check = async () => {
      try {
        const { order } = await fetchOrder()
        if (!active) return
        applyOrder(order)
        if (order.payment?.status !== 'PAID' && !['PAYMENT_FAILED', 'CANCELLED'].includes(order.status) && attempt++ < 15) {
          timer = window.setTimeout(() => void check(), 2000)
        }
      } catch (reason) {
        if (!active) return
        setStatus('unavailable')
        setError(reason instanceof Error ? reason.message : 'Order details could not be loaded.')
      }
    }
    void check()
    return () => { active = false; window.clearTimeout(timer) }
  }, [applyOrder, fetchOrder, orderNumber])

  const refreshStatus = useCallback(async (showSpinner = false) => {
    if (!orderNumber) return
    if (showSpinner) {
      setRefreshing(true)
      setError('')
    }
    try {
      const { order } = await fetchOrder()
      applyOrder(order)
    } catch (reason) {
      setStatus('unavailable')
      setError(reason instanceof Error ? reason.message : 'Order details could not be loaded.')
    } finally {
      if (showSpinner) setRefreshing(false)
    }
  }, [applyOrder, fetchOrder, orderNumber])

  async function retryPayment() {
    setRetrying(true)
    setError('')
    try {
      const result = await api<{ payment: { redirectUrl: string } }>(`/customer/orders/${encodeURIComponent(orderId)}/payment`, { method: 'POST' })
      setPaymentLink(result.payment.redirectUrl)
      await refreshStatus()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Payment could not be retried.')
    } finally {
      setRetrying(false)
    }
  }

  const heading = status === 'paid' ? t.paymentPaid
    : status === 'failed' ? t.paymentFailed
      : status === 'checking' ? t.paymentChecking
        : status === 'unavailable' ? t.paymentUnavailable
          : t.paymentPending

  return <main className="payment-return">
    <a className="wordmark" href="/"><img className="brand-mark-image" src={brandMark} alt="" /><span className="brand-name">BASSEM <b>GLASS</b><small>EGYPT</small></span></a>
    <span className={`payment-return-icon ${status === 'failed' || status === 'unavailable' ? 'failed' : ''}`}>{status === 'checking' ? <LoaderCircle className="spin" /> : status === 'failed' || status === 'unavailable' ? <X /> : <Check />}</span>
    <div className="eyebrow">{t.payment}</div>
    <h1>{heading}</h1>
    {orderNumber && <p>{t.orderReference} · <strong>{orderNumber}</strong></p>}
    {orderTotal !== null && <p>{t.orderTotal} · <strong>{money(orderTotal, isArabic ? 'ar-EG' : 'en-EG')}</strong></p>}
    {status === 'pending' && <p>{t.paymentPendingInstructions}</p>}
    {error && <div className="form-error">{error}</div>}
    <div className="payment-return-actions">
      {status === 'pending' && paymentLink && <a className="button button-dark" href={paymentLink} target="_blank" rel="noopener noreferrer">{t.payByCard}<ArrowUpRight size={15} /></a>}
      {status === 'pending' && orderId && <button className="button button-outline" onClick={() => void refreshStatus(true)} disabled={refreshing}>{refreshing && <LoaderCircle className="spin" size={15} />}{t.checkPayment}</button>}
      {status === 'failed' && canRetryPayment && orderId && <button className="button button-dark" onClick={() => void retryPayment()} disabled={retrying}>{retrying && <LoaderCircle className="spin" size={15} />}{t.retryPayment}</button>}
      <a className="button button-outline" href="/">{t.returnStore}</a>
    </div>
  </main>
}

export default App
