'use client';

import { Button } from './Button';
import { DoorOpen, Loader2, Settings, UserRound } from 'lucide-react';
import { QuiverLogo, ShoppingCartLogo, UserLogo, MarketLogo } from './logos';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import SignUpModal from './authModals/SignUpModal';
import LoginModal  from './authModals/LogInModal';
import CompleteYourProfileModal from './authModals/CompleteYourProfileModal';
import { AUTH_BACKDROP } from './authModals/CommonModal';
import { supabase } from '@/src/lib/supabase/client';
import { signOut } from '@/src/services/authService';
import { getAccountType } from '@/src/services/accountService';
import { HOME_ROUTE } from '@/src/lib/routes';
import { queueSuccessToast, showToast } from '@/src/lib/toast';
import StudentSearch from './studentUi/StudentSearch';
import NotificationMenu from './NotificationMenu';

type AuthModal = 'login' | 'signup' | 'profile' | null;

/** Dispatch this window event (e.g. from the landing page's Shop Now button) to open the sign-up modal. */
export const OPEN_SIGNUP_EVENT = 'quiver:open-signup';

const AUTH_ERRORS: Record<string, string> = {
  domain: 'Please use your DLSU Google account (@dlsu.edu.ph).',
  cancelled: 'Google sign-in was cancelled. Please try again.',
  failed: 'Sign-in failed or the link has expired. Please try again.',
  no_account: 'No account found for this Google account. Please sign up first.',
};

export interface HeaderProps {
  loggedIn? : boolean;
  student?: boolean;
  onLogin?: () => void;
  onCreateAccount?: () => void;
}

// Account dropdown under the person icon (student and org headers).
const USER_MENU_CLASS =
  'absolute right-0 top-[calc(100%+10px)] z-50 flex w-max min-w-[132px] flex-col rounded-[10px] border border-[#E2E8F0] bg-white p-1 font-body shadow-[0px_8px_24px_-6px_rgba(0,77,49,0.25),0px_2px_6px_rgba(0,0,0,0.08)]';
const USER_MENU_ITEM_CLASS =
  'flex w-full items-center gap-2 whitespace-nowrap rounded-[7px] px-2.5 py-1.5 text-left text-[13px] font-semibold outline-none transition-colors disabled:cursor-wait disabled:opacity-70';

export const Header = ({
  student,
  loggedIn,
}: HeaderProps) => {
  const router = useRouter();

  /** Smooth-scrolls to a landing page section; from other pages, goes to the landing page at that section. */
  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.replaceState(null, '', `#${id}`);
    } else {
      router.push(`/#${id}`);
    }
  };
  const [activeModal, setActiveModal] = useState<AuthModal>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  // after a successful login the backdrop stays up until the next page replaces this one
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (!redirecting) return;
    const t = setTimeout(() => setRedirecting(false), 10000); // safety net if navigation stalls
    return () => {
      clearTimeout(t);
      // cacheComponents keeps this page alive (hidden) after navigating away, which runs this
      // cleanup; reset so the overlay isn't still up when the user comes back (e.g. after logout).
      setRedirecting(false);
    };
  }, [redirecting]);

  // /auth/callback redirects back to "/" with these params.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get('auth_error');
    const completeProfile = params.get('complete_profile');
    if (!error && !completeProfile) return;

    if (error) {
      setAuthError(AUTH_ERRORS[error] ?? AUTH_ERRORS.failed);
      showToast('error', AUTH_ERRORS[error] ?? AUTH_ERRORS.failed);
      setActiveModal('signup');
    } else {
      setActiveModal('profile');
    }
    window.history.replaceState({}, document.title, window.location.pathname);
  }, []);

  // Keep logged-out tabs in sync: if a student or org logs in from another tab
  // (password or Google), this tab moves to their home page as well.
  useEffect(() => {
    if (loggedIn) return;
    let checking = false;

    /** If someone logged in (e.g. from another tab), sends this tab to their home page. Skips new students. */
    const redirectIfLoggedIn = async () => {
      if (checking || document.visibilityState !== 'visible') return;
      checking = true;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const account = await getAccountType(supabase, user.id);
        // full load: the client router may still hold pages rendered while logged out
        if (account !== 'new') window.location.replace(HOME_ROUTE[account]);
      } finally {
        checking = false;
      }
    };

    // Fires across tabs for password logins (Supabase broadcasts auth changes).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      // defer: calling Supabase inside this callback can deadlock its auth lock
      if (event === 'SIGNED_IN') setTimeout(() => void redirectIfLoggedIn(), 0);
    });
    // Google logins finish server-side and aren't broadcast, so also re-check
    // whenever the user comes back to this tab.
    document.addEventListener('visibilitychange', redirectIfLoggedIn);
    window.addEventListener('focus', redirectIfLoggedIn);

    return () => {
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', redirectIfLoggedIn);
      window.removeEventListener('focus', redirectIfLoggedIn);
    };
  }, [loggedIn, router]);

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [isCartMenuOpen, setIsCartMenuOpen] = useState(false);
  const cartMenuRef = useRef<HTMLDivElement>(null);

  // Close the cart menu on outside click or Escape.
  useEffect(() => {
    if (!isCartMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!cartMenuRef.current?.contains(e.target as Node)) setIsCartMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCartMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isCartMenuOpen]);

  /** Closes the cart menu and opens one of the carts. */
  const goToCart = (path: string) => {
    setIsCartMenuOpen(false);
    router.push(path);
  };

  // Close the user menu on outside click.
  useEffect(() => {
    if (!isUserMenuOpen) return;
    /** Closes the user menu when clicking anywhere outside it. */
    const onClick = (e: MouseEvent) => {
      if (!userMenuRef.current?.contains(e.target as Node)) setIsUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [isUserMenuOpen]);

  /** Logs out, closes the user menu and returns to the public home page. */
  const handleLogout = async () => {
    setIsLoggingOut(true);
    await signOut();
    setIsLoggingOut(false);
    setIsUserMenuOpen(false);
    window.location.replace('/'); // full load so no logged-in page state survives
  };

  // Keep logged-in tabs in sync: logging out in any tab sends this one home too.
  useEffect(() => {
    if (!loggedIn) return;

    /** Sends this tab to "/" if the user is no longer logged in (e.g. logged out in another tab). */
    const goHomeIfLoggedOut = async () => {
      if (document.visibilityState !== 'visible') return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) window.location.replace('/');
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setTimeout(() => window.location.replace('/'), 0);
    });
    document.addEventListener('visibilitychange', goHomeIfLoggedOut);
    window.addEventListener('focus', goHomeIfLoggedOut);

    return () => {
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', goHomeIfLoggedOut);
      window.removeEventListener('focus', goHomeIfLoggedOut);
    };
  }, [loggedIn, router]);

  // Let other parts of the page (e.g. the hero's Shop Now button) open the sign-up modal.
  useEffect(() => {
    if (loggedIn) return;
    const onOpenSignUp = () => {
      setAuthError(null);
      setActiveModal('signup');
    };
    window.addEventListener(OPEN_SIGNUP_EVENT, onOpenSignUp);
    return () => window.removeEventListener(OPEN_SIGNUP_EVENT, onOpenSignUp);
  }, [loggedIn]);

  /** Opens an auth modal (or closes all with `null`) and clears any old auth error. */
  const openModal = (modal: AuthModal) => {
    setAuthError(null);
    setActiveModal(modal);
  };

  return (
    <header>
    <div
      className={`flex w-full items-center justify-between bg-[#008A58] shadow-[0px_4px_8.8px_rgba(0,0,0,0.4)] ${
        loggedIn && student
          ? 'flex-wrap gap-x-4 gap-y-3 px-4 py-3 md:h-[59px] md:flex-nowrap md:px-6 md:py-0 lg:grid lg:grid-cols-[minmax(max-content,20.55fr)_minmax(max-content,35.9fr)_minmax(0,29fr)_minmax(max-content,14.55fr)] lg:gap-0 lg:px-[1.65%]'
          : loggedIn
            ? 'grid h-24 grid-cols-[minmax(0,1fr)_auto] grid-rows-2 gap-x-3 px-4 lg:h-[59px] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:grid-rows-1 lg:px-[45px]'
            : 'h-[59px]'
      }`}
    >
        {loggedIn ? (
          student ? ( /* IF STUDENT */
            <>
                <div className="flex shrink-0 items-center gap-1 whitespace-nowrap md:ml-[21px] lg:ml-[calc(45px_-_1.65vw)]">
                  <QuiverLogo />
                  <div className = "flex flex-row items-end">
                    <h1 className={`font-heading flex items-center text-[21.6867px] leading-[30px] font-normal text-white`}>
                      The Quiver
                    </h1>
                  </div>
                </div>

                <div className="order-3 flex w-full items-center justify-between gap-3 md:order-none md:w-auto md:justify-start lg:justify-between lg:pr-[5.55vw]"> {/* NAV OPTIONS */}
                  <Button
                    size="small"
                    type='nav'
                    textColor='#FFFFFF'
                    hoverTextColor='#b9dccf'
                    onClick={() => router.push('/landing')}
                    label="Home"
                    fontSize={15}
                  />
                  <Button
                    primary
                    size="small"
                    type='nav'
                    textColor='#FFFFFF'
                    hoverTextColor='#b9dccf'
                    onClick={() => router.push('/organizations')}
                    label="Organizations"
                    fontSize={15}
                  />
                  <Button
                    primary
                    size="small"
                    type='nav'
                    textColor='#FFFFFF'
                    hoverTextColor='#b9dccf'
                    onClick={() => router.push('/studentPreOrders')}
                    label="Pre-Orders"
                    fontSize={15}
                  />
                  <Button
                    primary
                    size="small"
                    type='nav'
                    textColor='#FFFFFF'
                    hoverTextColor='#b9dccf'
                    onClick={() => router.push('/studentOrders')}
                    label="Orders"
                    fontSize={15}
                  />
                </div>
                <StudentSearch />
                <div className="flex h-9 shrink-0 items-center justify-evenly gap-3 border-l border-[#00B775] pl-3 md:gap-4 md:pl-4 lg:h-[70%] lg:w-full lg:gap-0 lg:pl-0">
                  <NotificationMenu student />
                  <div ref={cartMenuRef} className="relative">
                    <button
                      type="button"
                      aria-label="Carts"
                      aria-haspopup="menu"
                      aria-expanded={isCartMenuOpen}
                      onClick={() => goToCart('/cart')}
                      className="flex items-center rounded text-white transition-colors hover:text-[#b9dccf] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      {/* Same 1px nudge as the Button logos, so the cart and account icons line up. */}
                      <span className="flex translate-y-px items-center">
                        <ShoppingCartLogo width={16} height={16}/>
                      </span>
                    </button>
                  </div>
                  <div ref={userMenuRef} className="relative ml-1 sm:ml-2">
                    <Button
                      primary
                      size="small"
                      type='nav'
                      textColor='#FFFFFF'
                      hoverTextColor='#b9dccf'
                      onClick={() => setIsUserMenuOpen((open) => !open)}
                      logo={<UserLogo width={16} height={16}/>}
                      fontSize={20}
                    />
                    {isUserMenuOpen && (
                      <div
                        role="menu"
                        className={USER_MENU_CLASS}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            router.push('/studentProfile');
                          }}
                          className={`${USER_MENU_ITEM_CLASS} text-[#145B46] hover:bg-[#E6FAF2] focus-visible:bg-[#E6FAF2]`}
                        >
                          <UserRound aria-hidden="true" size={15} strokeWidth={2.25} />
                          Profile
                        </button>
                        <div role="separator" className="mx-2 my-1 h-px bg-[#E2E8F0]" />
                        <button
                          type="button"
                          role="menuitem"
                          disabled={isLoggingOut}
                          onClick={() => void handleLogout()}
                          className={`${USER_MENU_ITEM_CLASS} text-[#B91C1C] hover:bg-[#FDECEC] focus-visible:bg-[#FDECEC]`}
                        >
                          {isLoggingOut
                            ? <Loader2 aria-hidden="true" size={15} className="animate-spin" />
                            : <DoorOpen aria-hidden="true" size={15} strokeWidth={2.25} />}
                          {isLoggingOut ? 'Logging out…' : 'Log out'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
          </>
          ) : 
              <>
                <div className="col-start-1 row-start-1 flex items-center gap-1 whitespace-nowrap">
                  <QuiverLogo />
                  <div className = "flex flex-row items-center">
                    <h1 className={`font-heading flex items-center text-[21.6867px] leading-[30px] font-normal text-white`}>
                      The Quiver
                    </h1>
                    <div className="flex font-heading text-white text-[12px] border border-1 border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.12)] rounded-2xl px-2.5 py-1 ml-2">
                      Seller Hub
                    </div>
                  </div>
                </div>

                <nav aria-label="Organization navigation" className="col-span-2 row-start-2 flex min-w-0 items-center justify-self-center gap-[clamp(0.5rem,3vw,1.5rem)] lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:gap-[60px]">
                  <Button
                    size="small"
                    type='nav'
                    textColor='#FFFFFF'
                    hoverTextColor='#b9dccf'
                    onClick={() => router.push('/dashboard')}
                    label="Dashboard"
                    fontSize={15}
                  />
                  <Button
                    primary
                    size="small"
                    type='nav'
                    textColor='#FFFFFF'
                    hoverTextColor='#b9dccf'
                    onClick={() => router.push('/sales')}
                    label="Sales"
                    fontSize={15}
                  />
                  <Button
                    primary
                    size="small"
                    type='nav'
                    textColor='#FFFFFF'
                    hoverTextColor='#b9dccf'
                    onClick={() => router.push('/orgOrders')}
                    label="Orders"
                    fontSize={15}
                  />
                  <Button
                    primary
                    size="small"
                    type='nav'
                    textColor='#FFFFFF'
                    hoverTextColor='#b9dccf'
                    onClick={() => router.push('/inventory')}
                    label="Inventory"
                    fontSize={15}
                  />
                </nav>

                <div className="col-start-2 row-start-1 flex items-center justify-self-end gap-2 lg:col-start-3 lg:gap-5">
                  <div className="h-9 w-px self-stretch bg-[#00B775]"></div>
                  <NotificationMenu student={false} />
                  <div ref={userMenuRef} className="relative ml-1 sm:ml-2">
                    <Button
                      primary
                      size="small"
                      type='nav'
                      textColor='#FFFFFF'
                      hoverTextColor='#b9dccf'
                      onClick={() => setIsUserMenuOpen((open) => !open)}
                      logo={<UserLogo width={16} height={16}/>}
                      fontSize={20}
                    />
                    {isUserMenuOpen && (
                      <div
                        role="menu"
                        className={USER_MENU_CLASS}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            router.push('/orgProfile');
                          }}
                          className={`${USER_MENU_ITEM_CLASS} text-[#145B46] hover:bg-[#E6FAF2] focus-visible:bg-[#E6FAF2]`}
                        >
                          <Settings aria-hidden="true" size={15} strokeWidth={2.25} />
                          Account Settings
                        </button>
                        <div role="separator" className="mx-2 my-1 h-px bg-[#E2E8F0]" />
                        <button
                          type="button"
                          role="menuitem"
                          disabled={isLoggingOut}
                          onClick={() => void handleLogout()}
                          className={`${USER_MENU_ITEM_CLASS} text-[#B91C1C] hover:bg-[#FDECEC] focus-visible:bg-[#FDECEC]`}
                        >
                          {isLoggingOut
                            ? <Loader2 aria-hidden="true" size={15} className="animate-spin" />
                            : <DoorOpen aria-hidden="true" size={15} strokeWidth={2.25} />}
                          {isLoggingOut ? 'Logging out…' : 'Log out'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
            </>
        ) : (
          <>
            <div className="mx-[45px] flex flex-row items-center justify-between gap-1">
              <QuiverLogo />
              <div className = "flex flex-row items-end">
                <h1 className={`font-heading flex items-center text-[21.6867px] leading-[30px] font-normal text-white`}>
                  The Quiver
                </h1>
              </div>
            </div>
              <div className="flex items-center gap-[30px]">
                <Button
                  size="small"
                  onClick={() => scrollToSection('home')}
                  textColor='#FFFFFF'
                  hoverTextColor='#b9dccf'
                  label="Home"
                  fontSize={15}
                  type='nav'
                />
                <Button
                  primary
                  size="small"
                  onClick={() => scrollToSection('about-us')}
                  textColor='#FFFFFF'
                  hoverTextColor='#b9dccf'
                  label="About Us"
                  fontSize={15}
                  type='nav'
                />
                <Button
                  size="small"
                  onClick={() => scrollToSection('faqs')}
                  textColor='#FFFFFF'
                  hoverTextColor='#b9dccf'
                  label="FAQs"
                  fontSize={15}
                  type='nav'
                />
            </div>
            <div className ="border-l-2 border-[#00B775] pl-5 mx-[45px] flex items-center flex-row gap-[8px]"> {/* LOGIN AND SIGNUP */}
              <Button
                primary
                size="small"
                onClick={() => openModal('login')}
                label="Log In"
                paddingX={10}
                paddingY={6}
                textColor='#FFFFFF'
                hoverTextColor='#b9dccf'
                type='nav'
                fontSize={15}
              />
              <Button
                size="small"
                onClick={() => openModal('signup')}
                label="Sign Up"
                paddingX={10}
                paddingY={6}
                textColor='#FFFFFF'
                hoverTextColor='#00B775'
                fontSize={15}
                type='nav'
              />
            </div>
          </>
        )}
    </div>

    <LoginModal
      isOpen={activeModal === 'login'}
      onClose={() => openModal(null)}
      externalError={authError}
      onSwitchToSignUp={() => openModal('signup')}
      onLoggedIn={(account) => {
        if (account === 'new') {
          openModal('profile');
        } else {
          setRedirecting(true);
          openModal(null);
          const home = HOME_ROUTE[account];
          queueSuccessToast(home, 'You’re signed in.');
          window.location.replace(home); // full load: fresh server render with the new session
        }
      }}
    />

    <SignUpModal
      isOpen={activeModal === 'signup'}
      onClose={() => openModal(null)}
      externalError={authError}
      onSwitchToLogin={() => openModal('login')}
      onSignedUp={() => openModal('profile')}
    />

    <CompleteYourProfileModal
      isOpen={activeModal === 'profile'}
      onClose={() => openModal(null)}
      onComplete={() => {
        setRedirecting(true); // the modal itself navigates to /landing
        openModal(null);
      }}
    />

    {redirecting && (
      <div className={AUTH_BACKDROP} aria-busy="true" aria-live="polite">
        <p className="font-body text-[15px] text-white">Logging you in…</p>
      </div>
    )}
  </header>
)
};
