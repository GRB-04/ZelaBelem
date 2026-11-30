import { useState, useRef, useEffect } from 'react'
import {
  Bell, Search, UserCircle2, Sun, Moon, LogOut, Settings,
  User, ShieldCheck, X, Menu
} from 'lucide-react'

interface TopBarProps {
  search: string
  onSearchChange: (value: string) => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  userName?: string
  onLogout?: () => void
  isAdmin?: boolean
}

function TopBar({
  search,
  onSearchChange,
  theme,
  onToggleTheme,
  userName = 'Convidado',
  onLogout,
  isAdmin = false,
}: TopBarProps) {
  const [desktopMenuOpen, setDesktopMenuOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen]   = useState(false)
  const [searchOpen, setSearchOpen]           = useState(false)

  const desktopMenuRef = useRef<HTMLDivElement>(null)
  const mobileMenuRef  = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const isDark = theme === 'dark'

  /* close menus on outside click */
  useEffect(() => {
    function outside(e: MouseEvent) {
      if (desktopMenuRef.current && !desktopMenuRef.current.contains(e.target as Node)) {
        setDesktopMenuOpen(false)
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [])

  /* focus search input when overlay opens */
  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])

  /* ── shared style tokens ── */
  const overlayBg = isDark ? 'rgba(14,14,20,0.97)' : 'rgba(240,244,248,0.97)'
  const borderColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)'
  const textPrimary = isDark ? '#f0f0f5' : '#111827'
  const textMuted   = isDark ? '#8888a0' : '#6b7280'

  return (
    <header className="topbar">

      {/* ── Mobile full-screen search overlay ── */}
      {searchOpen && (
        <div className="topbar-search-overlay" style={{ background: overlayBg }}>
          <div className="searchbar searchbar--full">
            <Search size={16} />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Buscar ocorrências, bairros ou categorias..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Buscar ocorrências"
            />
          </div>
          <button
            className="icon-button"
            onClick={() => { setSearchOpen(false); onSearchChange('') }}
            aria-label="Fechar busca"
          >
            <X size={20} />
          </button>
        </div>
      )}

      {/* ── Brand ── */}
      <div className="topbar-left">
        <img src="/logo.png" alt="Zela Belém" className="brand-logo" />
        <div>
          <h1 className="brand-title">Zela Belém</h1>
          <p className="brand-subtitle">Sistema colaborativo de problemas urbanos</p>
        </div>
      </div>

      {/* ── Desktop searchbar (hidden on mobile) ── */}
      <div className="searchbar searchbar--desktop">
        <Search size={16} />
        <input
          type="text"
          placeholder="Buscar ocorrências, bairros ou categorias..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label="Buscar ocorrências"
        />
      </div>

      {/* ── Desktop actions (hidden on mobile) ── */}
      <div className="topbar-actions topbar-actions--desktop">
        <button className="icon-button" onClick={onToggleTheme}
          aria-label={isDark ? 'Tema claro' : 'Tema escuro'}>
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button className="icon-button" aria-label="Notificações">
          <Bell size={18} />
        </button>
        <div className="profile-menu-container" ref={desktopMenuRef}>
          <button
            className={`profile-button${isAdmin ? ' profile-button--admin' : ''}`}
            onClick={() => setDesktopMenuOpen(p => !p)}
            aria-label="Menu do usuário"
            aria-expanded={desktopMenuOpen}
          >
            {isAdmin ? <ShieldCheck size={18} /> : <UserCircle2 size={18} />}
            <span className="profile-button-name">{userName}</span>
            {isAdmin && <span className="admin-badge-pill">Admin</span>}
          </button>
          {desktopMenuOpen && (
            <DropdownMenu
              isAdmin={isAdmin}
              onClose={() => setDesktopMenuOpen(false)}
              onLogout={onLogout}
            />
          )}
        </div>
      </div>

      {/* ── Mobile action bar (search + hamburger) ── */}
      <div className="topbar-actions topbar-actions--mobile">
        <button className="icon-button" onClick={() => setSearchOpen(true)} aria-label="Buscar">
          <Search size={20} />
        </button>

        <div className="profile-menu-container" ref={mobileMenuRef}>
          <button
            className="icon-button topbar-hamburger"
            onClick={() => setMobileMenuOpen(p => !p)}
            aria-label="Menu"
            aria-expanded={mobileMenuOpen}
          >
            <Menu size={22} />
          </button>

          {/* Mobile slide-down menu */}
          {mobileMenuOpen && (
            <div className="mobile-menu-panel" style={{
              background: overlayBg,
              borderColor,
            }}>
              {/* User row */}
              <div className="mobile-menu-user" style={{ borderColor }}>
                <div className="mobile-menu-avatar" style={{
                  background: isAdmin ? 'rgba(245,158,11,0.15)' : 'rgba(99,102,241,0.15)',
                  borderColor: isAdmin ? '#f59e0b' : '#6366f1',
                }}>
                  {isAdmin ? <ShieldCheck size={20} color="#f59e0b" /> : <UserCircle2 size={20} color="#818cf8" />}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, color: textPrimary }}>{userName}</div>
                  <div style={{ fontSize: 11, color: textMuted }}>{isAdmin ? 'Administrador' : 'Cidadão'}</div>
                </div>
              </div>

              {/* Quick toggles */}
              <div className="mobile-menu-toggles" style={{ borderColor }}>
                <button className="mobile-menu-toggle" onClick={() => { onToggleTheme(); setMobileMenuOpen(false) }}
                  style={{ color: textPrimary }}>
                  {isDark ? <Sun size={18} color="#f59e0b" /> : <Moon size={18} color="#6366f1" />}
                  <span>{isDark ? 'Modo Claro' : 'Modo Escuro'}</span>
                </button>
                <button className="mobile-menu-toggle" style={{ color: textPrimary }}
                  onClick={() => setMobileMenuOpen(false)}>
                  <Bell size={18} color="#34d399" />
                  <span>Notificações</span>
                </button>
              </div>

              {/* Account actions */}
              {!isAdmin && (
                <div style={{ borderTop: `1px solid ${borderColor}`, padding: '6px 4px' }}>
                  <button className="mobile-menu-item" style={{ color: textPrimary }}
                    onClick={() => { setMobileMenuOpen(false); alert('Perfil em desenvolvimento.') }}>
                    <User size={16} /> <span>Meu Perfil</span>
                  </button>
                  <button className="mobile-menu-item" style={{ color: textPrimary }}
                    onClick={() => { setMobileMenuOpen(false); alert('Configurações em desenvolvimento.') }}>
                    <Settings size={16} /> <span>Configurações</span>
                  </button>
                </div>
              )}

              <div style={{ borderTop: `1px solid ${borderColor}`, padding: '6px 4px' }}>
                <button className="mobile-menu-item mobile-menu-item--danger"
                  onClick={() => { setMobileMenuOpen(false); onLogout?.() }}>
                  <LogOut size={16} /> <span>Sair</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

/* ── Desktop dropdown (unchanged) ── */
function DropdownMenu({
  isAdmin, onClose, onLogout,
}: { isAdmin: boolean; onClose: () => void; onLogout?: () => void }) {
  return (
    <div className="profile-dropdown">
      <div className="profile-dropdown-header">
        {isAdmin
          ? <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#f59e0b' }}>
              <ShieldCheck size={14} /> Administrador
            </span>
          : 'Opções do Usuário'}
      </div>
      {!isAdmin && (
        <>
          <button type="button" className="profile-dropdown-item"
            onClick={() => { onClose(); alert('Perfil em desenvolvimento.') }}>
            <User size={16} /><span>Meu Perfil</span>
          </button>
          <button type="button" className="profile-dropdown-item"
            onClick={() => { onClose(); alert('Configurações em desenvolvimento.') }}>
            <Settings size={16} /><span>Configurações</span>
          </button>
        </>
      )}
      <button type="button" className="profile-dropdown-item profile-dropdown-item--logout"
        onClick={() => { onClose(); onLogout?.() }}>
        <LogOut size={16} /><span>Sair</span>
      </button>
    </div>
  )
}

export default TopBar