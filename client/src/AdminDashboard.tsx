import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import {
  ArrowLeft, BarChart3, Check, CircleUserRound,
  FileImage, LayoutDashboard, Link2, LoaderCircle, LogOut, Package, Pencil, Plus, Save,
  Settings2, ShieldCheck, ShoppingBag, Trash2, Truck, Users, X,
} from 'lucide-react'
import brandMark from './assets/Logo-mark.png'
import { api, money } from './api'
import type {
  AboutSection, AdminUser, Analytics, Category, ContactInfo, Product, SocialLink, StoreOrder, StoreSettings, User,
} from './api'
import { adminPermission, adminStatus, adminText, type AdminLanguage } from './admin-copy'
import './admin.css'

type Tab = 'overview' | 'products' | 'categories' | 'orders' | 'about' | 'contact' | 'social' | 'settings' | 'admins'
type ProductDraft = Omit<Product, 'id' | 'category' | 'isDemo'> & { id?: string }
type AboutDraft = Omit<AboutSection, 'id'> & { id?: string }
type SocialDraft = Omit<SocialLink, 'id' | 'icon'> & { id?: string }

const emptyProduct = (): ProductDraft => ({
  nameEn: '', nameAr: '', descriptionEn: '', descriptionAr: '', sku: '',
  price: 0, compareAtPrice: null, stock: 0, imageUrl: '', categoryId: '', isActive: true,
})
const emptyAbout = (): AboutDraft => ({
  titleEn: '', titleAr: '', bodyEn: '', bodyAr: '', imageUrl: '', sortOrder: 0, isActive: true,
})
const emptySocial = (): SocialDraft => ({
  label: '', url: '', logoUrl: '', sortOrder: 0, isActive: true,
})
const emptyContact = (): ContactInfo => ({
  email: '', phone: '', addressEn: '', addressAr: '', hoursEn: '', hoursAr: '', mapUrl: '',
})

const tabs: Array<{ id: Tab; label: string; icon: typeof LayoutDashboard; permission?: string }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, permission: 'ANALYTICS_READ' },
  { id: 'products', label: 'Products', icon: Package, permission: 'PRODUCTS_READ' },
  { id: 'categories', label: 'Categories', icon: ShoppingBag, permission: 'CATEGORIES_READ' },
  { id: 'orders', label: 'Orders', icon: Truck, permission: 'ORDERS_READ' },
  { id: 'about', label: 'About page', icon: FileImage, permission: 'ABOUT_READ' },
  { id: 'contact', label: 'Contact page', icon: CircleUserRound, permission: 'CONTACT_READ' },
  { id: 'social', label: 'Social media', icon: Link2, permission: 'SOCIAL_READ' },
  { id: 'settings', label: 'Delivery & fees', icon: Settings2, permission: 'SETTINGS_READ' },
  { id: 'admins', label: 'Administrators', icon: ShieldCheck, permission: 'ADMINS_READ' },
]

interface Props {
  user: User
  language: AdminLanguage
  onLanguageChange: (language: AdminLanguage) => void
  onLogout: () => void
}

export default function AdminDashboard({ user, language, onLanguageChange, onLogout }: Props) {
  const [tab, setTab] = useState<Tab>('overview')
  const [busy, setBusy] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [orders, setOrders] = useState<StoreOrder[]>([])
  const [sections, setSections] = useState<AboutSection[]>([])
  const [contact, setContact] = useState<ContactInfo>(emptyContact())
  const [hasContact, setHasContact] = useState(false)
  const [social, setSocial] = useState<SocialLink[]>([])
  const [settings, setSettings] = useState<StoreSettings>({ deliveryFeeCairo: 75, deliveryFeeGiza: 85, freeDeliveryAbove: null })
  const [admins, setAdmins] = useState<AdminUser[]>([])
  const [availablePermissions, setAvailablePermissions] = useState<string[]>([])
  const [productDraft, setProductDraft] = useState<ProductDraft>(emptyProduct())
  const [categoryDraft, setCategoryDraft] = useState<Partial<Category>>({ nameEn: '', nameAr: '', slug: '', sortOrder: 0, isActive: true })
  const [aboutDraft, setAboutDraft] = useState<AboutDraft>(emptyAbout())
  const [socialDraft, setSocialDraft] = useState<SocialDraft>(emptySocial())
  const [adminDraft, setAdminDraft] = useState({ name: '', email: '', phone: '', password: '', permissions: [] as string[] })
  const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null)

  const isSuperAdmin = user.role === 'SUPER_ADMIN'
  const isArabic = language === 'ar'
  const t = (text: string) => adminText(language, text)
  const can = (permission: string) => isSuperAdmin || user.permissions.includes(permission)
  const visibleTabs = useMemo(() => tabs.filter((item) => !item.permission || can(item.permission)), [user])

  const loadTab = useCallback(async (selected: Tab) => {
    setBusy(true)
    setError('')
    try {
      if (selected === 'overview') {
        setAnalytics(await api<Analytics>('/admin/analytics'))
      } else if (selected === 'products') {
        const [productResult, categoryResult] = await Promise.all([
          api<{ products: Product[] }>('/admin/products'),
          api<{ categories: Category[] }>('/admin/categories'),
        ])
        setProducts(productResult.products)
        setCategories(categoryResult.categories)
      } else if (selected === 'categories') {
        setCategories((await api<{ categories: Category[] }>('/admin/categories')).categories)
      } else if (selected === 'orders') {
        setOrders((await api<{ orders: StoreOrder[] }>('/admin/orders?limit=100')).orders)
      } else if (selected === 'about') {
        setSections((await api<{ sections: AboutSection[] }>('/admin/content/about')).sections)
      } else if (selected === 'contact') {
        const result = await api<{ contact: ContactInfo | null }>('/admin/content/contact')
        setContact(result.contact || emptyContact())
        setHasContact(Boolean(result.contact))
      } else if (selected === 'social') {
        setSocial((await api<{ links: SocialLink[] }>('/admin/content/social')).links)
      } else if (selected === 'settings') {
        const result = await api<{ settings: StoreSettings | null }>('/admin/settings')
        if (result.settings) setSettings(result.settings)
      } else if (selected === 'admins') {
        const result = await api<{ admins: AdminUser[]; availablePermissions: string[] }>('/admin/admins')
        setAdmins(result.admins)
        setAvailablePermissions(result.availablePermissions)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load this section.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => { void loadTab(tab) }, [tab, loadTab])

  async function complete(message: string, refresh = tab) {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3500)
    await loadTab(refresh)
  }

  async function remove(path: string, message: string) {
    if (!window.confirm(t('Delete this item? This action cannot be undone.'))) return
    try {
      await api(path, { method: 'DELETE' })
      await complete(message)
    } catch (reason) {
      setError(reason instanceof Error ? adminText(language, reason.message) : t('Delete failed.'))
    }
  }

  async function uploadImage(file?: File): Promise<string | undefined> {
    if (!file) return
    const form = new FormData()
    form.append('file', file)
    setUploadingImage(true)
    try {
      const result = await api<{ url: string }>('/admin/upload', { method: 'POST', body: form })
      setNotice(t('Image uploaded. Save the form to publish it.'))
      return result.url
    } catch (reason) {
      setError(reason instanceof Error ? adminText(language, reason.message) : t('Image upload failed.'))
      return undefined
    } finally {
      setUploadingImage(false)
    }
  }

  if (!visibleTabs.some((item) => item.id === tab)) {
    return (
      <main className="admin-denied">
        <ShieldCheck size={34} />
        <h1>{t('Administrator permissions required')}</h1>
        <p>{t('Your account does not have permission to view this dashboard.')}</p>
        <a className="button button-outline" href="/">{t('Back to storefront')}</a>
      </main>
    )
  }

  return (
    <div className="admin-layout" dir={isArabic ? 'rtl' : 'ltr'}>
      <aside className="admin-sidebar">
        <a className="admin-brand" href="/"><img src={brandMark} alt="" /><span>Bassem Glass<small>{t('STORE ADMIN')}</small></span></a>
        <div className="admin-menu-label">{t('WORKSPACE')}</div>
        <nav className="admin-nav" aria-label={t('Administration')}>
          {visibleTabs.map(({ id, label, icon: Icon }) => (
            <button type="button" className={tab === id ? 'active' : ''} key={id} onClick={() => setTab(id)}>
              <Icon size={17} strokeWidth={1.8} />{t(label)}
              {tab === id && <span className="nav-active-mark" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="admin-user"><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span>{user.name}<small>{t(isSuperAdmin ? 'Primary super admin' : 'Administrator')}</small></span></div>
          <button type="button" className="logout-button" onClick={onLogout}><LogOut size={16} />{t('Sign out')}</button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <a className="back-store" href="/"><ArrowLeft size={16} />{t('View storefront')}</a>
          <div className="admin-topbar-right"><span className="status-dot" />{t('Store is online')}<span className="admin-divider" />{t('EGP · Cairo & Giza')}<button type="button" className="admin-language-toggle" onClick={() => onLanguageChange(isArabic ? 'en' : 'ar')} aria-label={t('Change language')}>{isArabic ? 'English' : 'العربية'}</button></div>
        </header>
        <section className="admin-content">
          <div className="admin-page-heading">
            <div><div className="eyebrow">{t('BASSEM GLASS / MANAGEMENT')}</div><h1>{t(tabs.find((item) => item.id === tab)?.label || 'Overview')}</h1></div>
            <span className="admin-date">{new Intl.DateTimeFormat(isArabic ? 'ar-EG' : 'en-EG', { dateStyle: 'full' }).format(new Date())}</span>
          </div>
          {error && <div className="admin-alert error"><X size={16} />{adminText(language, error)}<button onClick={() => setError('')} aria-label={t('Dismiss error')}><X size={14} /></button></div>}
          {notice && <div className="admin-alert success"><Check size={16} />{notice}</div>}
          {busy && <div className="admin-loading"><LoaderCircle size={20} className="spin" />{t('Loading store data…')}</div>}

          {tab === 'overview' && analytics && <Overview analytics={analytics} language={language} />}
          {tab === 'products' && <Products products={products} categories={categories} draft={productDraft} setDraft={setProductDraft} can={can} remove={remove} complete={complete} setError={setError} uploadImage={uploadImage} uploadingImage={uploadingImage} language={language} />}
          {tab === 'categories' && <Categories categories={categories} draft={categoryDraft} setDraft={setCategoryDraft} can={can} remove={remove} complete={complete} setError={setError} language={language} />}
          {tab === 'orders' && <Orders orders={orders} can={can} complete={complete} setError={setError} language={language} />}
          {tab === 'about' && <About sections={sections} draft={aboutDraft} setDraft={setAboutDraft} can={can} remove={remove} complete={complete} setError={setError} uploadImage={uploadImage} uploadingImage={uploadingImage} language={language} />}
          {tab === 'contact' && <Contact contact={contact} setContact={setContact} hasContact={hasContact} can={can} complete={complete} remove={remove} setError={setError} language={language} />}
          {tab === 'social' && <Social links={social} draft={socialDraft} setDraft={setSocialDraft} can={can} remove={remove} complete={complete} uploadImage={uploadImage} uploadingImage={uploadingImage} setError={setError} language={language} />}
          {tab === 'settings' && <Settings settings={settings} setSettings={setSettings} can={can} complete={complete} setError={setError} language={language} />}
          {tab === 'admins' && <Administrators admins={admins} draft={adminDraft} setDraft={setAdminDraft} availablePermissions={availablePermissions} editing={editingAdmin} setEditing={setEditingAdmin} can={can} remove={remove} complete={complete} setError={setError} language={language} />}
        </section>
      </main>
    </div>
  )
}

function Overview({ analytics, language }: { analytics: Analytics; language: AdminLanguage }) {
  const t = (text: string) => adminText(language, text)
  const maxRevenue = Math.max(1, ...analytics.monthly.map((point) => point.revenue))
  return (
    <div className="admin-stack">
      <div className="metric-grid">
        <Metric icon={BarChart3} label={t('Revenue · last 12 months')} value={money(analytics.summary.revenue, language === 'ar' ? 'ar-EG' : 'en-EG')} detail={language === 'ar' ? `${analytics.summary.paidOrders} ${t('confirmed orders')}` : `${analytics.summary.paidOrders} confirmed orders`} />
        <Metric icon={ShoppingBag} label={t('Confirmed orders')} value={analytics.summary.paidOrders} detail={t('Paid or in fulfilment')} />
        <Metric icon={Users} label={t('Customer accounts')} value={analytics.summary.customers} detail={t('Registered customers')} />
        <Metric icon={Package} label={t('Live products')} value={analytics.summary.products} detail={t('Demo products excluded')} />
      </div>
      <div className="admin-card chart-card">
        <div className="card-heading"><div><h2>{t('Revenue overview')}</h2><p>{t('Monthly EGP · last 12 months')}</p></div><span className="chart-legend"><i />{t('Revenue')}</span></div>
        <div className="chart-bars" role="img" aria-label={t('Monthly revenue bar chart')}>
          {analytics.monthly.map((point) => (
            <div className="chart-column" key={point.month} title={`${point.month}: ${money(point.revenue, language === 'ar' ? 'ar-EG' : 'en-EG')}`}>
              <span className="chart-value">{point.revenue ? money(point.revenue, language === 'ar' ? 'ar-EG' : 'en-EG') : ''}</span>
              <div className="chart-bar-track"><div className="chart-bar" style={{ height: `${Math.max(3, (point.revenue / maxRevenue) * 100)}%` }} /></div>
              <span className="chart-month">{new Date(`${point.month}-02`).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en', { month: 'short' })}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="admin-card">
        <div className="card-heading"><div><h2>{t('Recent orders')}</h2><p>{t('Latest activity across the store')}</p></div><ShoppingBag size={19} /></div>
        <OrderTable orders={analytics.recentOrders} language={language} />
      </div>
    </div>
  )
}

function Metric({ icon: Icon, label, value, detail }: { icon: typeof BarChart3; label: string; value: string | number; detail: string }) {
  return <article className="metric-card"><span className="metric-icon"><Icon size={18} /></span><p>{label}</p><strong>{value}</strong><small>{detail}</small></article>
}

function Products({ products, categories, draft, setDraft, can, remove, complete, setError, uploadImage, uploadingImage, language }: {
  products: Product[]; categories: Category[]; draft: ProductDraft; setDraft: (value: ProductDraft) => void
  can: (permission: string) => boolean; remove: (path: string, message: string) => Promise<void>
  complete: (message: string) => Promise<void>; setError: (message: string) => void
  uploadImage: (file?: File) => Promise<string | undefined>; uploadingImage: boolean
  language: AdminLanguage
}) {
  const t = (text: string) => adminText(language, text)
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft.imageUrl) {
      setError(t('Upload a product image before saving.'))
      return
    }
    try {
      await api(draft.id ? `/admin/products/${draft.id}` : '/admin/products', {
        method: draft.id ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...draft, price: Number(draft.price), compareAtPrice: draft.compareAtPrice === '' ? null : Number(draft.compareAtPrice), stock: Number(draft.stock), sku: draft.sku || null }),
      })
      setDraft(emptyProduct())
      await complete(t(draft.id ? 'Product changes saved.' : 'Product added. Temporary demo products have been cleared.'))
    } catch (error) { setError(error instanceof Error ? adminText(language, error.message) : t('Product could not be saved.')) }
  }
  return (
    <div className="admin-stack">
      <div className="admin-card">
        <div className="card-heading"><div><h2>{t(draft.id ? 'Edit product' : 'Add a product')}</h2><p>{t('Bilingual product details, pricing, stock and photography.')}</p></div>{draft.id && <button className="icon-button" onClick={() => setDraft(emptyProduct())} aria-label={t('Cancel edit')}><X size={17} /></button>}</div>
        <form className="admin-form product-form" onSubmit={save}>
          <Field label={t('Product name · English')}><input dir="ltr" required value={draft.nameEn} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} /></Field>
          <Field label={t('Product name · Arabic')}><input required dir="rtl" value={draft.nameAr} onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })} /></Field>
          <Field label={t('Price · EGP')}><input dir="ltr" type="number" min="0" step="0.01" required value={draft.price} onChange={(e) => setDraft({ ...draft, price: Number(e.target.value) })} /></Field>
          <Field label={t('Compare-at price')}><input dir="ltr" type="number" min="0" step="0.01" value={draft.compareAtPrice ?? ''} onChange={(e) => setDraft({ ...draft, compareAtPrice: e.target.value ? Number(e.target.value) : null })} /></Field>
          <Field label={t('Stock quantity')}><input dir="ltr" type="number" min="0" required value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: Number(e.target.value) })} /></Field>
          <Field label={t('Category')}><select required value={draft.categoryId} onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}><option value="">{t('Choose category')}</option>{categories.map((category) => <option key={category.id} value={category.id}>{language === 'ar' ? category.nameAr : category.nameEn}</option>)}</select></Field>
          <Field label={t('SKU · optional')}><input dir="ltr" value={draft.sku || ''} onChange={(e) => setDraft({ ...draft, sku: e.target.value })} /></Field>
          <ImageUploadField label={t('Product image')} value={draft.imageUrl} required disabled={!can(draft.id ? 'PRODUCTS_UPDATE' : 'PRODUCTS_CREATE') || uploadingImage} uploading={uploadingImage} uploadImage={uploadImage} onChange={(imageUrl) => setDraft({ ...draft, imageUrl })} language={language} />
          <Field label={t('Description · English')} wide><textarea dir="ltr" rows={2} value={draft.descriptionEn} onChange={(e) => setDraft({ ...draft, descriptionEn: e.target.value })} /></Field>
          <Field label={t('Description · Arabic')} wide><textarea rows={2} dir="rtl" value={draft.descriptionAr} onChange={(e) => setDraft({ ...draft, descriptionAr: e.target.value })} /></Field>
          <label className="check-line"><input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />{t('Visible in storefront')}</label>
          <div className="form-actions"><button className="button button-primary" disabled={!can(draft.id ? 'PRODUCTS_UPDATE' : 'PRODUCTS_CREATE') || uploadingImage}><Save size={15} />{t(draft.id ? 'Save changes' : 'Create product')}</button></div>
        </form>
      </div>
      <div className="admin-card"><div className="card-heading"><div><h2>{t('Product catalogue')} <span className="count-pill">{products.length}</span></h2><p>{t('Manage availability, inventory and product details.')}</p></div></div>
        <div className="data-table-wrap"><table className="data-table"><thead><tr><th>{t('Product')}</th><th>{t('Category')}</th><th>{t('Price')}</th><th>{t('Stock')}</th><th>{t('Status')}</th><th /></tr></thead><tbody>
          {products.map((product) => <tr key={product.id}><td><div className="table-product"><img src={product.imageUrl} alt="" /><span>{language === 'ar' ? product.nameAr : product.nameEn}<small>{product.isDemo ? t('Temporary demo item') : product.sku || t('No SKU')}</small></span></div></td><td>{language === 'ar' ? product.category?.nameAr || '—' : product.category?.nameEn || '—'}</td><td>{money(product.price, language === 'ar' ? 'ar-EG' : 'en-EG')}</td><td>{product.stock}</td><td><span className={`status-pill ${product.isActive ? 'status-live' : 'status-off'}`}>{t(product.isActive ? 'Live' : 'Hidden')}</span></td><td><div className="row-actions">
            {can('PRODUCTS_UPDATE') && <button className="icon-button" onClick={() => setDraft({ ...product, sku: product.sku || '', compareAtPrice: product.compareAtPrice ?? null })} aria-label={`${t('Edit')} ${language === 'ar' ? product.nameAr : product.nameEn}`}><Pencil size={15} /></button>}
            {can('PRODUCTS_DELETE') && <button className="icon-button danger-icon" onClick={() => void remove(`/admin/products/${product.id}`, t('Product deleted.'))} aria-label={`${t('Delete')} ${language === 'ar' ? product.nameAr : product.nameEn}`}><Trash2 size={15} /></button>}
          </div></td></tr>)}
          {!products.length && <EmptyRow colSpan={6} text={t('No products yet. Add your first product above.')} />}
        </tbody></table></div>
      </div>
    </div>
  )
}

function Categories({ categories, draft, setDraft, can, remove, complete, setError, language }: {
  categories: Category[]; draft: Partial<Category>; setDraft: (value: Partial<Category>) => void
  can: (permission: string) => boolean; remove: (path: string, message: string) => Promise<void>
  complete: (message: string) => Promise<void>; setError: (message: string) => void
  language: AdminLanguage
}) {
  const t = (text: string) => adminText(language, text)
  async function save(event: FormEvent) {
    event.preventDefault()
    try {
      await api(draft.id ? `/admin/categories/${draft.id}` : '/admin/categories', {
        method: draft.id ? 'PATCH' : 'POST',
        body: JSON.stringify({ nameEn: draft.nameEn, nameAr: draft.nameAr, slug: draft.slug, sortOrder: Number(draft.sortOrder || 0), isActive: draft.isActive ?? true }),
      })
      setDraft({ nameEn: '', nameAr: '', slug: '', sortOrder: 0, isActive: true })
      await complete(t('Category saved.'))
    } catch (error) { setError(error instanceof Error ? adminText(language, error.message) : t('Category could not be saved.')) }
  }
  return <div className="admin-stack">
    <div className="admin-card"><div className="card-heading"><div><h2>{t(draft.id ? 'Edit category' : 'Create category')}</h2><p>{t('Categories are shown in the storefront navigation.')}</p></div></div>
      <form className="admin-form product-form" onSubmit={save}>
        <Field label={t('Name · English')}><input dir="ltr" required value={draft.nameEn || ''} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} /></Field>
        <Field label={t('Name · Arabic')}><input required dir="rtl" value={draft.nameAr || ''} onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })} /></Field>
        <Field label={t('URL slug')}><input dir="ltr" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={draft.slug || ''} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} /></Field>
        <Field label={t('Sort order')}><input dir="ltr" type="number" min="0" value={draft.sortOrder || 0} onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) })} /></Field>
        <label className="check-line"><input type="checkbox" checked={draft.isActive ?? true} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />{t('Show in navigation')}</label>
        <div className="form-actions"><button className="button button-primary" disabled={!can(draft.id ? 'CATEGORIES_UPDATE' : 'CATEGORIES_CREATE')}><Save size={15} />{t('Save category')}</button></div>
      </form>
    </div>
    <div className="admin-card"><div className="card-heading"><div><h2>{t('Store categories')}</h2><p>{t('Deleting a category with products is blocked to protect the catalogue.')}</p></div></div>
      <div className="data-table-wrap"><table className="data-table"><thead><tr><th>{t('English')}</th><th>{t('Arabic')}</th><th>{t('Slug')}</th><th>{t('Navigation')}</th><th /></tr></thead><tbody>
        {categories.map((category) => <tr key={category.id}><td dir="ltr">{category.nameEn}</td><td dir="rtl">{category.nameAr}</td><td dir="ltr"><code>{category.slug}</code></td><td><span className={`status-pill ${category.isActive ? 'status-live' : 'status-off'}`}>{t(category.isActive ? 'Visible' : 'Hidden')}</span></td><td><div className="row-actions">{can('CATEGORIES_UPDATE') && <button className="icon-button" onClick={() => setDraft(category)} aria-label={`${t('Edit')} ${t('Category')}`}><Pencil size={15} /></button>}{can('CATEGORIES_DELETE') && <button className="icon-button danger-icon" onClick={() => void remove(`/admin/categories/${category.id}`, t('Category deleted.'))} aria-label={`${t('Delete')} ${t('Category')}`}><Trash2 size={15} /></button>}</div></td></tr>)}
        {!categories.length && <EmptyRow colSpan={5} text={t('Create a product category to get started.')} />}
      </tbody></table></div>
    </div>
  </div>
}

function Orders({ orders, can, complete, setError, language }: { orders: StoreOrder[]; can: (permission: string) => boolean; complete: (message: string) => Promise<void>; setError: (message: string) => void; language: AdminLanguage }) {
  const t = (text: string) => adminText(language, text)
  async function updateStatus(order: StoreOrder, status: string) {
    try {
      await api(`/admin/orders/${order.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
      await complete(language === 'ar' ? `تم تحديث الطلب ${order.orderNumber}.` : `Order ${order.orderNumber} updated.`)
    } catch (error) { setError(error instanceof Error ? adminText(language, error.message) : t('Order status could not be updated.')) }
  }
  return <div className="admin-card"><div className="card-heading"><div><h2>{t('Customer orders')} <span className="count-pill">{orders.length}</span></h2><p>{t('Review and update order fulfilment.')}</p></div></div>
    <div className="data-table-wrap"><table className="data-table"><thead><tr><th>{t('Order')}</th><th>{t('Customer')}</th><th>{t('Placed')}</th><th>{t('Total')}</th><th>{t('Fulfilment')}</th><th>{t('Update status')}</th></tr></thead><tbody>
      {orders.map((order) => <tr key={order.id}><td><strong>{order.orderNumber}</strong><small className="table-subline">{order.items?.length || 0} {t('item types')} · {adminStatus(language, order.paymentMethod)}</small></td><td>{order.customerName}<small className="table-subline" dir="ltr">{order.customerEmail}</small></td><td>{new Date(order.createdAt).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-EG')}</td><td>{money(order.total, language === 'ar' ? 'ar-EG' : 'en-EG')}<small className="table-subline">{adminStatus(language, order.payment?.status || 'PAYMENT PENDING')}</small></td><td><span className={`status-pill status-${order.status.toLowerCase()}`}>{adminStatus(language, order.status)}</span></td><td><select disabled={!can('ORDERS_UPDATE') || ['DELIVERED', 'CANCELLED'].includes(order.status)} value={order.status} onChange={(e) => void updateStatus(order, e.target.value)} aria-label={`${t('Change status for')} ${order.orderNumber}`}>{['PENDING_PAYMENT', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'PAYMENT_FAILED'].map((status) => <option key={status} value={status}>{adminStatus(language, status)}</option>)}</select></td></tr>)}
      {!orders.length && <EmptyRow colSpan={6} text={t('New customer orders will appear here.')} />}
    </tbody></table></div>
  </div>
}

function OrderTable({ orders, language }: { orders: StoreOrder[]; language: AdminLanguage }) {
  const t = (text: string) => adminText(language, text)
  return <div className="data-table-wrap"><table className="data-table"><thead><tr><th>{t('Order')}</th><th>{t('Customer')}</th><th>{t('Date')}</th><th>{t('Total')}</th><th>{t('Status')}</th></tr></thead><tbody>
    {orders.map((order) => <tr key={order.id}><td><strong>{order.orderNumber}</strong></td><td>{order.customerName}</td><td>{new Date(order.createdAt).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-EG')}</td><td>{money(order.total, language === 'ar' ? 'ar-EG' : 'en-EG')}</td><td><span className={`status-pill status-${order.status.toLowerCase()}`}>{adminStatus(language, order.status)}</span></td></tr>)}
    {!orders.length && <EmptyRow colSpan={5} text={t('No orders yet.')} />}
  </tbody></table></div>
}

function About({ sections, draft, setDraft, can, remove, complete, setError, uploadImage, uploadingImage, language }: {
  sections: AboutSection[]; draft: AboutDraft; setDraft: (value: AboutDraft) => void
  can: (permission: string) => boolean; remove: (path: string, message: string) => Promise<void>
  complete: (message: string) => Promise<void>; setError: (message: string) => void
  uploadImage: (file?: File) => Promise<string | undefined>; uploadingImage: boolean
  language: AdminLanguage
}) {
  const t = (text: string) => adminText(language, text)
  async function save(event: FormEvent) {
    event.preventDefault()
    try {
      await api(draft.id ? `/admin/content/about/${draft.id}` : '/admin/content/about', {
        method: draft.id ? 'PATCH' : 'POST', body: JSON.stringify(draft),
      })
      setDraft(emptyAbout())
      await complete(t('About page section saved.'))
    } catch (error) { setError(error instanceof Error ? adminText(language, error.message) : t('About page could not be saved.')) }
  }
  return <div className="admin-stack">
    <div className="admin-card"><div className="card-heading"><div><h2>{t(draft.id ? 'Edit story section' : 'Add a story section')}</h2><p>{t('Keep your brand story available in Arabic and English.')}</p></div></div>
      <form className="admin-form product-form" onSubmit={save}>
        <Field label={t('Title · English')}><input dir="ltr" required value={draft.titleEn} onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })} /></Field>
        <Field label={t('Title · Arabic')}><input required dir="rtl" value={draft.titleAr} onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })} /></Field>
        <Field label={t('Story · English')} wide><textarea dir="ltr" required rows={3} value={draft.bodyEn} onChange={(e) => setDraft({ ...draft, bodyEn: e.target.value })} /></Field>
        <Field label={t('Story · Arabic')} wide><textarea required rows={3} dir="rtl" value={draft.bodyAr} onChange={(e) => setDraft({ ...draft, bodyAr: e.target.value })} /></Field>
        <ImageUploadField label={t('Story image')} value={draft.imageUrl || ''} disabled={!can(draft.id ? 'ABOUT_UPDATE' : 'ABOUT_CREATE') || uploadingImage} uploading={uploadingImage} uploadImage={uploadImage} onChange={(imageUrl) => setDraft({ ...draft, imageUrl })} language={language} />
        <Field label={t('Display order')}><input dir="ltr" type="number" min="0" value={draft.sortOrder} onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) })} /></Field>
        <div className="form-actions"><button className="button button-primary" disabled={!can(draft.id ? 'ABOUT_UPDATE' : 'ABOUT_CREATE') || uploadingImage}><Save size={15} />{t('Save section')}</button></div>
      </form>
    </div>
    <div className="admin-card"><div className="card-heading"><div><h2>{t('Published sections')}</h2><p>{t("Order is controlled by each section's display order.")}</p></div></div>
      <div className="content-list">{sections.map((section) => <article className="content-list-row" key={section.id}><div><strong dir="auto">{language === 'ar' ? section.titleAr : section.titleEn}</strong><p dir="auto">{language === 'ar' ? section.titleEn : section.titleAr}</p></div><div className="row-actions">{can('ABOUT_UPDATE') && <button className="icon-button" onClick={() => setDraft(section)} aria-label={`${t('Edit')} ${t('section')}`}><Pencil size={15} /></button>}{can('ABOUT_DELETE') && <button className="icon-button danger-icon" onClick={() => void remove(`/admin/content/about/${section.id}`, t('About section deleted.'))} aria-label={`${t('Delete')} ${t('section')}`}><Trash2 size={15} /></button>}</div></article>)}{!sections.length && <p className="empty-note">{t('No About page sections published.')}</p>}</div>
    </div>
  </div>
}

function Contact({ contact, setContact, hasContact, can, complete, remove, setError, language }: {
  contact: ContactInfo; setContact: (value: ContactInfo) => void; hasContact: boolean
  can: (permission: string) => boolean; complete: (message: string) => Promise<void>
  remove: (path: string, message: string) => Promise<void>; setError: (message: string) => void
  language: AdminLanguage
}) {
  const t = (text: string) => adminText(language, text)
  async function save(event: FormEvent) {
    event.preventDefault()
    try {
      await api('/admin/content/contact', { method: hasContact ? 'PUT' : 'POST', body: JSON.stringify({ ...contact, mapUrl: contact.mapUrl || null }) })
      await complete(t('Contact page saved.'))
    } catch (error) { setError(error instanceof Error ? adminText(language, error.message) : t('Contact details could not be saved.')) }
  }
  return <div className="admin-card"><div className="card-heading"><div><h2>{t('Store contact information')}</h2><p>{t('Public contact details shown on the Contact page and footer.')}</p></div>{hasContact && can('CONTACT_DELETE') && <button className="button button-danger-outline" onClick={() => void remove('/admin/content/contact', t('Contact details deleted.'))}><Trash2 size={15} />{t('Delete page details')}</button>}</div>
    <form className="admin-form product-form" onSubmit={save}>
      <Field label={t('Business email')}><input dir="ltr" type="email" required value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} /></Field>
      <Field label={t('Phone')}><input dir="ltr" required value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></Field>
      <Field label={t('Address · English')}><input dir="ltr" required value={contact.addressEn} onChange={(e) => setContact({ ...contact, addressEn: e.target.value })} /></Field>
      <Field label={t('Address · Arabic')}><input required dir="rtl" value={contact.addressAr} onChange={(e) => setContact({ ...contact, addressAr: e.target.value })} /></Field>
      <Field label={t('Business hours · English')}><input dir="ltr" required value={contact.hoursEn} onChange={(e) => setContact({ ...contact, hoursEn: e.target.value })} /></Field>
      <Field label={t('Business hours · Arabic')}><input required dir="rtl" value={contact.hoursAr} onChange={(e) => setContact({ ...contact, hoursAr: e.target.value })} /></Field>
      <Field label={t('Map link')} wide><input dir="ltr" type="url" value={contact.mapUrl || ''} onChange={(e) => setContact({ ...contact, mapUrl: e.target.value })} /></Field>
      <div className="form-actions"><button className="button button-primary" disabled={!can(hasContact ? 'CONTACT_UPDATE' : 'CONTACT_CREATE')}><Save size={15} />{t('Save contact page')}</button></div>
    </form>
  </div>
}

function Social({ links, draft, setDraft, can, remove, complete, uploadImage, uploadingImage, setError, language }: {
  links: SocialLink[]; draft: SocialDraft; setDraft: (value: SocialDraft) => void
  can: (permission: string) => boolean; remove: (path: string, message: string) => Promise<void>
  complete: (message: string) => Promise<void>; uploadImage: (file?: File) => Promise<string | undefined>
  uploadingImage: boolean; setError: (message: string) => void
  language: AdminLanguage
}) {
  const t = (text: string) => adminText(language, text)
  async function save(event: FormEvent) {
    event.preventDefault()
    try {
      await api(draft.id ? `/admin/content/social/${draft.id}` : '/admin/content/social', { method: draft.id ? 'PATCH' : 'POST', body: JSON.stringify(draft) })
      setDraft(emptySocial())
      await complete(t('Social media link saved.'))
    } catch (error) { setError(error instanceof Error ? adminText(language, error.message) : t('Social link could not be saved.')) }
  }
  return <div className="admin-stack">
    <div className="admin-card"><div className="card-heading"><div><h2>{t(draft.id ? 'Edit social profile' : 'Add a social profile')}</h2><p>{t('Platform icons are detected from the URL. Upload a custom logo to override.')}</p></div></div>
      <form className="admin-form product-form" onSubmit={save}>
        <Field label={t('Label')}><input required value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></Field>
        <Field label={t('Profile URL')}><input dir="ltr" required type="url" placeholder="https://instagram.com/…" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} /></Field>
        <ImageUploadField label={t('Custom logo')} value={draft.logoUrl || ''} disabled={!can(draft.id ? 'SOCIAL_UPDATE' : 'SOCIAL_CREATE') || uploadingImage} uploading={uploadingImage} uploadImage={uploadImage} onChange={(logoUrl) => setDraft({ ...draft, logoUrl })} language={language} />
        <Field label={t('Display order')}><input dir="ltr" type="number" min="0" value={draft.sortOrder} onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) })} /></Field>
        <label className="check-line"><input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />{t('Show on storefront')}</label>
        <div className="form-actions"><button className="button button-primary" disabled={!can(draft.id ? 'SOCIAL_UPDATE' : 'SOCIAL_CREATE') || uploadingImage}><Save size={15} />{t('Save social link')}</button></div>
      </form>
    </div>
    <div className="admin-card"><div className="card-heading"><div><h2>{t('Connected profiles')}</h2><p>{t('Custom logos take priority over automatically detected icons.')}</p></div></div>
      <div className="social-admin-list">{links.map((link) => <div className="social-admin-row" key={link.id}><span className="social-logo">{link.logoUrl ? <img src={link.logoUrl} alt="" /> : <Link2 size={17} />}</span><span><strong>{link.label}</strong><small dir="ltr">{link.url}</small></span><span className="social-detected">{link.icon === 'custom' ? t('Custom') : link.icon}</span><div className="row-actions">{can('SOCIAL_UPDATE') && <button className="icon-button" onClick={() => setDraft(link)} aria-label={`${t('Edit')} ${t('social link')}`}><Pencil size={15} /></button>}{can('SOCIAL_DELETE') && <button className="icon-button danger-icon" onClick={() => void remove(`/admin/content/social/${link.id}`, t('Social link deleted.'))} aria-label={`${t('Delete')} ${t('social link')}`}><Trash2 size={15} /></button>}</div></div>)}{!links.length && <p className="empty-note">{t('Add a profile link to connect your social channels.')}</p>}</div>
    </div>
  </div>
}

function Settings({ settings, setSettings, can, complete, setError, language }: {
  settings: StoreSettings; setSettings: (value: StoreSettings) => void
  can: (permission: string) => boolean; complete: (message: string) => Promise<void>; setError: (message: string) => void
  language: AdminLanguage
}) {
  const t = (text: string) => adminText(language, text)
  async function save(event: FormEvent) {
    event.preventDefault()
    try {
      await api('/admin/settings', { method: 'PUT', body: JSON.stringify({
        deliveryFeeCairo: Number(settings.deliveryFeeCairo),
        deliveryFeeGiza: Number(settings.deliveryFeeGiza),
        freeDeliveryAbove: settings.freeDeliveryAbove === '' || settings.freeDeliveryAbove == null ? null : Number(settings.freeDeliveryAbove),
      }) })
      await complete(t('Delivery settings updated.'))
    } catch (error) { setError(error instanceof Error ? adminText(language, error.message) : t('Delivery settings could not be saved.')) }
  }
  return <div className="admin-card"><div className="card-heading"><div><h2>{t('Delivery coverage & fees')}</h2><p>{t('Customers can check out only to Cairo or Giza addresses.')}</p></div><span className="coverage-chip"><span className="status-dot" />{t('Cairo & Giza only')}</span></div>
    <form className="admin-form product-form" onSubmit={save}>
      <Field label={t('Cairo delivery fee · EGP')}><input dir="ltr" type="number" min="0" step="0.01" required value={settings.deliveryFeeCairo} onChange={(e) => setSettings({ ...settings, deliveryFeeCairo: Number(e.target.value) })} /></Field>
      <Field label={t('Giza delivery fee · EGP')}><input dir="ltr" type="number" min="0" step="0.01" required value={settings.deliveryFeeGiza} onChange={(e) => setSettings({ ...settings, deliveryFeeGiza: Number(e.target.value) })} /></Field>
      <Field label={t('Free delivery from · EGP')}><input dir="ltr" type="number" min="0" step="0.01" placeholder={t('Disabled')} value={settings.freeDeliveryAbove ?? ''} onChange={(e) => setSettings({ ...settings, freeDeliveryAbove: e.target.value ? Number(e.target.value) : null })} /></Field>
      <div className="form-actions"><button className="button button-primary" disabled={!can('SETTINGS_UPDATE')}><Save size={15} />{t('Save delivery fees')}</button></div>
    </form>
  </div>
}

function Administrators({ admins, draft, setDraft, availablePermissions, editing, setEditing, can, remove, complete, setError, language }: {
  admins: AdminUser[]; draft: { name: string; email: string; phone: string; password: string; permissions: string[] }
  setDraft: (value: { name: string; email: string; phone: string; password: string; permissions: string[] }) => void
  availablePermissions: string[]; editing: AdminUser | null; setEditing: (value: AdminUser | null) => void
  can: (permission: string) => boolean; remove: (path: string, message: string) => Promise<void>
  complete: (message: string) => Promise<void>; setError: (message: string) => void
  language: AdminLanguage
}) {
  const t = (text: string) => adminText(language, text)
  const permissionNames = availablePermissions.map((permission) => ({
    id: permission,
    title: adminPermission(language, permission),
  }))
  async function create(event: FormEvent) {
    event.preventDefault()
    try {
      await api('/admin/admins', { method: 'POST', body: JSON.stringify({ ...draft, phone: draft.phone || undefined }) })
      setDraft({ name: '', email: '', phone: '', password: '', permissions: [] })
      await complete(t('Administrator account created.'))
    } catch (error) { setError(error instanceof Error ? adminText(language, error.message) : t('Administrator could not be created.')) }
  }
  async function savePermissions() {
    if (!editing) return
    try {
      await api(`/admin/admins/${editing.id}`, { method: 'PATCH', body: JSON.stringify({ permissions: editing.permissions, isActive: editing.isActive }) })
      setEditing(null)
      await complete(t('Administrator access updated.'))
    } catch (error) { setError(error instanceof Error ? adminText(language, error.message) : t('Administrator access could not be updated.')) }
  }
  const toggle = (items: string[], permission: string) => items.includes(permission) ? items.filter((item) => item !== permission) : [...items, permission]
  return <div className="admin-stack">
    {can('ADMINS_CREATE') && <div className="admin-card"><div className="card-heading"><div><h2>{t('Invite an administrator')}</h2><p>{t('Only permissions you currently hold can be delegated.')}</p></div></div>
      <form className="admin-form product-form" onSubmit={create}>
        <Field label={t('Full name')}><input required minLength={2} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
        <Field label={t('Email')}><input dir="ltr" required type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></Field>
        <Field label={t('Phone')}><input dir="ltr" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} /></Field>
        <Field label={t('Temporary password')}><input dir="ltr" required type="password" minLength={12} value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} /><small>{t('At least 12 characters. Share securely.')}</small></Field>
        <div className="permission-grid wide">{permissionNames.map(({ id, title }) => <label className="permission-check" key={id}><input type="checkbox" checked={draft.permissions.includes(id)} onChange={() => setDraft({ ...draft, permissions: toggle(draft.permissions, id) })} disabled={!can(id)} />{title}</label>)}</div>
        <div className="form-actions"><button className="button button-primary"><Plus size={15} />{t('Create administrator')}</button></div>
      </form>
    </div>}
    <div className="admin-card"><div className="card-heading"><div><h2>{t('Administrator access')}</h2><p>{t('Every permission is enforced by Supabase data policies, not only this dashboard.')}</p></div></div>
      <div className="admin-list">{admins.map((admin) => <article className="admin-record" key={admin.id}>
        <div className="admin-record-heading"><span className="avatar">{admin.name.slice(0, 1).toUpperCase()}</span><span><strong>{admin.name}{admin.isPrimarySuperAdmin && <span className="protected-label">{t('PROTECTED')}</span>}</strong><small dir="ltr">{admin.email}</small><small>{t(admin.role === 'SUPER_ADMIN' ? 'Super admin' : 'Administrator')}</small></span><span className={`status-pill ${admin.isActive ? 'status-live' : 'status-off'}`}>{t(admin.isActive ? 'Active' : 'Disabled')}</span>
          {!admin.isPrimarySuperAdmin && can('ADMINS_UPDATE') && <button className="icon-button" onClick={() => setEditing(editing?.id === admin.id ? null : admin)} aria-label={t('Edit admin permissions')}><Pencil size={15} /></button>}
          {!admin.isPrimarySuperAdmin && can('ADMINS_DELETE') && <button className="icon-button danger-icon" onClick={() => void remove(`/admin/admins/${admin.id}`, t('Administrator removed.'))} aria-label={t('Remove administrator')}><Trash2 size={15} /></button>}
        </div>
        {editing?.id === admin.id && <div className="admin-permission-editor"><div className="permission-grid">{permissionNames.map(({ id, title }) => <label className="permission-check" key={id}><input type="checkbox" checked={editing.permissions.includes(id)} onChange={() => setEditing({ ...editing, permissions: toggle(editing.permissions, id) })} disabled={!can(id)} />{title}</label>)}</div><label className="check-line"><input type="checkbox" checked={editing.isActive} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />{t('Administrator account enabled')}</label><button className="button button-primary button-small" onClick={() => void savePermissions()}><Save size={14} />{t('Save access')}</button></div>}
      </article>)}</div>
    </div>
  </div>
}

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return <label className={`admin-field ${wide ? 'wide' : ''}`}><span>{label}</span>{children}</label>
}

function ImageUploadField({ label, value, required = false, disabled, uploading, uploadImage, onChange, language }: {
  label: string
  value: string
  required?: boolean
  disabled: boolean
  uploading: boolean
  uploadImage: (file?: File) => Promise<string | undefined>
  onChange: (imageUrl: string) => void
  language: AdminLanguage
}) {
  const t = (text: string) => adminText(language, text)
  async function handleSelection(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    const imageUrl = await uploadImage(file)
    if (imageUrl) onChange(imageUrl)
    input.value = ''
  }

  return (
    <div className="admin-field">
      <span>{label}</span>
      <input aria-label={label} type="file" accept="image/png,image/jpeg,image/webp" required={required && !value} disabled={disabled} onChange={(event) => void handleSelection(event)} />
      <small>{uploading ? t('Uploading image…') : t('JPEG, PNG or WebP · maximum 5 MB')}</small>
      {value && <div className="image-upload-preview">
        <img src={value} alt="" />
        <span>{t('Image selected')}</span>
        <button type="button" className="icon-button danger-icon" onClick={() => onChange('')} aria-label={`${t('Remove')} ${label.toLowerCase()}`}>{t('Remove')}</button>
      </div>}
    </div>
  )
}

function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return <tr><td className="empty-cell" colSpan={colSpan}>{text}</td></tr>
}
