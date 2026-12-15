import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Compass,
  FileCheck2,
  GitCompare,
  Layers,
  Menu,
  Presentation,
  Radio,
  Signal,
  Target,
  Waves,
  X,
} from 'lucide-react';
import { INVESTIGATORS, InvestigatorId, RouteId } from './data/investigators';
import { Investigator01 } from './components/investigators/Investigator01';
import { Investigator02 } from './components/investigators/Investigator02';
import { Investigator03 } from './components/investigators/Investigator03';
import { Investigator04 } from './components/investigators/Investigator04';
import { Investigator05 } from './components/investigators/Investigator05';
import { PresentationMode, PresentationTarget } from './components/PresentationMode';
import {
  EngineeringGalleryView,
  FinalConclusionsView,
  OverviewDashboard,
  ProjectObjectivesView,
  ReferencesDocumentationView,
  ResultsComparisonView,
  TheoryBackgroundView,
} from './components/views/SharedViews';

const INITIAL_NAMES: Record<InvestigatorId, string> = {
  inv01: 'Investigator 01',
  inv02: 'Investigator 02',
  inv03: 'Investigator 03',
  inv04: 'Investigator 04',
  inv05: 'Investigator 05',
};

export default function App() {
  const [activeRoute, setActiveRoute] = useState<RouteId>('overview');
  const [investigatorNames, setInvestigatorNames] = useState<Record<InvestigatorId, string>>(INITIAL_NAMES);
  const [visitedInvestigators, setVisitedInvestigators] = useState<Record<InvestigatorId, boolean>>({
    inv01: false,
    inv02: false,
    inv03: false,
    inv04: false,
    inv05: false,
  });
  const [presentation, setPresentation] = useState<PresentationTarget | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const navigate = (route: RouteId) => {
    setActiveRoute(route);
    setMobileMenuOpen(false);
    if (route.startsWith('inv')) {
      setVisitedInvestigators((prev) => ({ ...prev, [route as InvestigatorId]: true }));
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const updateName = (id: InvestigatorId, name: string) => {
    setInvestigatorNames((prev) => ({ ...prev, [id]: name }));
  };

  const navGroups = [
    {
      heading: 'Main Navigation',
      items: [
        { id: 'overview' as RouteId, label: 'Project Overview', icon: Compass },
        { id: 'objectives' as RouteId, label: 'Project Objectives', icon: Target },
        { id: 'theory' as RouteId, label: 'Theory & Math Background', icon: BookOpen },
      ],
    },
    {
      heading: 'Investigators',
      items: [
        { id: 'inv01' as RouteId, label: `01 · ${investigatorNames.inv01}`, sub: 'Signal Generation', icon: Waves },
        { id: 'inv02' as RouteId, label: `02 · ${investigatorNames.inv02}`, sub: 'Statistical Properties', icon: BarChart3 },
        { id: 'inv03' as RouteId, label: `03 · ${investigatorNames.inv03}`, sub: 'Autocorrelation', icon: Activity },
        { id: 'inv04' as RouteId, label: `04 · ${investigatorNames.inv04}`, sub: 'Power Spectral Density', icon: Radio },
        { id: 'inv05' as RouteId, label: `05 · ${investigatorNames.inv05}`, sub: 'Digital Communication', icon: Signal },
      ],
    },
    {
      heading: 'Shared Navigation',
      items: [
        { id: 'comparison' as RouteId, label: 'Results Comparison', icon: GitCompare },
        { id: 'gallery' as RouteId, label: 'Engineering Gallery', icon: Layers },
        { id: 'conclusions' as RouteId, label: 'Final Conclusions', icon: FileCheck2 },
        { id: 'references' as RouteId, label: 'References & Docs', icon: BookOpen },
      ],
    },
  ];

  const renderContent = () => {
    if (activeRoute === 'overview') {
      return (
        <OverviewDashboard
          investigatorNames={investigatorNames}
          visitedInvestigators={visitedInvestigators}
          onNavigate={navigate}
          onUpdateName={updateName}
          onOpenGroupPresentation={() => setPresentation({ mode: 'group' })}
          onOpenInvestigatorPresentation={(id) => setPresentation({ mode: 'investigator', investigatorId: id })}
          onOpenUnifiedPresentation={() => setPresentation({ mode: 'unified_applications' })}
        />
      );
    }
    if (activeRoute === 'objectives') return <ProjectObjectivesView onNavigate={navigate} />;
    if (activeRoute === 'theory') return <TheoryBackgroundView />;
    if (activeRoute === 'comparison') return <ResultsComparisonView />;
    if (activeRoute === 'gallery') {
      return <EngineeringGalleryView investigatorNames={investigatorNames} onNavigate={navigate} />;
    }
    if (activeRoute === 'conclusions') {
      return (
        <FinalConclusionsView
          onOpenGroupPresentation={() => setPresentation({ mode: 'group' })}
          onOpenUnifiedPresentation={() => setPresentation({ mode: 'unified_applications' })}
        />
      );
    }
    if (activeRoute === 'references') {
      return <ReferencesDocumentationView investigatorNames={investigatorNames} onUpdateName={updateName} />;
    }

    const spec = INVESTIGATORS.find((i) => i.id === activeRoute)!;
    const commonProps = {
      spec,
      investigatorName: investigatorNames[spec.id],
      onUpdateName: (name: string) => updateName(spec.id, name),
      onOpenPresentation: () => setPresentation({ mode: 'investigator', investigatorId: spec.id }),
    };

    if (activeRoute === 'inv01') return <Investigator01 {...commonProps} />;
    if (activeRoute === 'inv02') return <Investigator02 {...commonProps} />;
    if (activeRoute === 'inv03') return <Investigator03 {...commonProps} />;
    if (activeRoute === 'inv04') return <Investigator04 {...commonProps} />;
    return (
      <Investigator05
        {...commonProps}
        onOpenUnifiedPresentation={() => setPresentation({ mode: 'unified_applications' })}
      />
    );
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col">
      {/* Top 3-Zone Laboratory Header */}
      <header className="sticky top-0 z-30 h-14 bg-[#0B111E]/95 backdrop-blur border-b border-slate-800 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-8">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-controls="laboratory-sidebar-nav"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-1.5 rounded border border-slate-700 text-slate-300 hover:text-white shrink-0"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="text-xs sm:text-base font-semibold tracking-tight text-slate-50 truncate sm:max-w-none whitespace-nowrap hover:text-cyan-300 transition-colors"
          >
            Random Signal Analysis Laboratory
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
          <button
            type="button"
            onClick={() => navigate('overview')}
            className={`whitespace-nowrap shrink-0 hover:text-slate-100 transition-colors ${activeRoute === 'overview' ? 'text-cyan-300' : ''}`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => navigate('theory')}
            className={`whitespace-nowrap shrink-0 hover:text-slate-100 transition-colors ${activeRoute === 'theory' ? 'text-cyan-300' : ''}`}
          >
            Theory
          </button>
          <button
            type="button"
            onClick={() => navigate('comparison')}
            className={`whitespace-nowrap shrink-0 hover:text-slate-100 transition-colors ${activeRoute === 'comparison' ? 'text-cyan-300' : ''}`}
          >
            Comparison
          </button>
          <button
            type="button"
            onClick={() => navigate('gallery')}
            className={`whitespace-nowrap shrink-0 hover:text-slate-100 transition-colors ${activeRoute === 'gallery' ? 'text-cyan-300' : ''}`}
          >
            Applications
          </button>
          <button
            type="button"
            onClick={() => navigate('references')}
            className={`whitespace-nowrap shrink-0 hover:text-slate-100 transition-colors ${activeRoute === 'references' ? 'text-cyan-300' : ''}`}
          >
            Deliverables
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setPresentation({ mode: 'group' })}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 text-xs font-semibold bg-cyan-400 text-slate-950 rounded-md hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
            Present Group
          </button>
        </div>
      </header>

      <div className="flex-1 flex relative">
        {mobileMenuOpen && (
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 top-14 z-30 bg-slate-950/75 backdrop-blur-xs lg:hidden"
          />
        )}

        {/* Persistent Laboratory Sidebar */}
        <aside
          id="laboratory-sidebar-nav"
          aria-label="Laboratory Navigation"
          className={`${
            mobileMenuOpen ? 'fixed inset-y-14 left-0 z-40 block w-72 shadow-2xl' : 'hidden'
          } lg:block lg:w-64 lg:shrink-0 bg-[#0B111E] border-r border-slate-800 overflow-y-auto p-4 space-y-6`}
        >
          {navGroups.map((group) => (
            <div key={group.heading} className="space-y-1.5">
              <div className="px-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                {group.heading}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-md flex items-start gap-2.5 transition-colors ${
                        active
                          ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                          : 'text-slate-300 hover:bg-slate-800/50 hover:text-slate-100 border border-transparent'
                      }`}
                    >
                      <Icon className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{item.label}</div>
                        {'sub' in item && item.sub && (
                          <div className="text-xs text-slate-400 truncate">{item.sub}</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl mx-auto w-full">
          {renderContent()}
        </main>
      </div>

      {presentation && (
        <PresentationMode
          target={presentation}
          investigatorNames={investigatorNames}
          onClose={() => setPresentation(null)}
        />
      )}
    </div>
  );
}
