import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Compass,
  FileCheck2,
  GitCompare,
  Menu,
  Presentation,
  Radio,
  Signal,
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
  FinalConclusionsView,
  OverviewDashboard,
  ResultsComparisonView,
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
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const updateName = (id: InvestigatorId, name: string) => {
    setInvestigatorNames((prev) => ({ ...prev, [id]: name }));
  };

  const navGroups = [
    {
      heading: 'Workspace',
      items: [{ id: 'overview' as RouteId, label: 'Project Overview', icon: Compass }],
    },
    {
      heading: 'Five Investigators',
      items: [
        {
          id: 'inv01' as RouteId,
          label: `1 · Random Signal Generation`,
          sub: investigatorNames.inv01,
          icon: Waves,
        },
        {
          id: 'inv02' as RouteId,
          label: `2 · Probability Distributions & Stats`,
          sub: investigatorNames.inv02,
          icon: BarChart3,
        },
        {
          id: 'inv03' as RouteId,
          label: `3 · Autocorrelation Analysis`,
          sub: investigatorNames.inv03,
          icon: Activity,
        },
        {
          id: 'inv04' as RouteId,
          label: `4 · Power Spectral Density`,
          sub: investigatorNames.inv04,
          icon: Radio,
        },
        {
          id: 'inv05' as RouteId,
          label: `5 · Digital Comm Under Noise`,
          sub: investigatorNames.inv05,
          icon: Signal,
        },
      ],
    },
    {
      heading: 'Synthesis',
      items: [
        { id: 'comparison' as RouteId, label: 'Cross-Domain Comparison', icon: GitCompare },
        { id: 'conclusions' as RouteId, label: 'Conclusions & All Q&A', icon: FileCheck2 },
      ],
    },
  ];

  const renderContent = () => {
    if (activeRoute === 'overview') {
      return (
        <OverviewDashboard
          investigatorNames={investigatorNames}
          onNavigate={navigate}
          onOpenGroupPresentation={() => setPresentation({ mode: 'group' })}
          onOpenUnifiedPresentation={() => setPresentation({ mode: 'unified_applications' })}
        />
      );
    }
    if (activeRoute === 'comparison') return <ResultsComparisonView />;
    if (activeRoute === 'conclusions') {
      return (
        <FinalConclusionsView
          onOpenGroupPresentation={() => setPresentation({ mode: 'group' })}
          onOpenUnifiedPresentation={() => setPresentation({ mode: 'unified_applications' })}
        />
      );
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
    <div className="min-h-screen bg-[#FFFFFF] text-[#172B4D] flex flex-col">
      {/* Focused Laboratory Header */}
      <header className="sticky top-0 z-30 h-16 bg-[#FFFFFF]/95 backdrop-blur border-b border-[#DCE3EB] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sm:gap-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-controls="laboratory-sidebar-nav"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 rounded-md border border-[#DCE3EB] bg-[#F5F7FA] text-[#172B4D] hover:border-[#175CD3] shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => navigate('overview')}
            className="text-lg sm:text-xl font-bold tracking-tight text-[#172B4D] truncate sm:max-w-none whitespace-nowrap hover:text-[#175CD3] transition-colors"
          >
            Random Signal Analysis Laboratory
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-[16px] font-medium text-[#52647A]">
          <button
            type="button"
            onClick={() => navigate('overview')}
            className={`whitespace-nowrap shrink-0 hover:text-[#172B4D] transition-colors ${activeRoute === 'overview' ? 'text-[#175CD3] font-semibold' : ''}`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => navigate('comparison')}
            className={`whitespace-nowrap shrink-0 hover:text-[#172B4D] transition-colors ${activeRoute === 'comparison' ? 'text-[#175CD3] font-semibold' : ''}`}
          >
            Comparison
          </button>
          <button
            type="button"
            onClick={() => navigate('conclusions')}
            className={`whitespace-nowrap shrink-0 hover:text-[#172B4D] transition-colors ${activeRoute === 'conclusions' ? 'text-[#175CD3] font-semibold' : ''}`}
          >
            Conclusions &amp; Q&amp;A
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setPresentation({ mode: 'group' })}
            className="inline-flex items-center gap-2 px-4 py-2 text-[16px] sm:text-[17px] font-semibold bg-[#175CD3] text-white rounded-md hover:bg-[#144EB8] shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            <Presentation className="w-4 h-4" aria-hidden="true" />
            Present Group
          </button>
        </div>
      </header>

      <div className="flex-1 flex relative">
        {mobileMenuOpen && (
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 top-16 z-30 bg-[#172B4D]/35 backdrop-blur-xs lg:hidden"
          />
        )}

        {/* Focused Sidebar */}
        <aside
          id="laboratory-sidebar-nav"
          aria-label="Laboratory Navigation"
          className={`${
            mobileMenuOpen ? 'fixed inset-y-16 left-0 z-40 block w-80 shadow-xl' : 'hidden'
          } lg:block lg:w-72 lg:shrink-0 bg-[#F5F7FA] border-r border-[#DCE3EB] overflow-y-auto p-4 space-y-6`}
        >
          {navGroups.map((group) => (
            <div key={group.heading} className="space-y-2">
              <div className="px-2.5 text-sm font-semibold uppercase tracking-wider text-[#52647A]">
                {group.heading}
              </div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-md flex items-start gap-3 transition-colors ${
                        active
                          ? 'bg-[#FFFFFF] text-[#175CD3] border border-[#175CD3]/35 shadow-xs'
                          : 'text-[#172B4D] hover:bg-[#FFFFFF]/80 border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`w-5 h-5 mt-0.5 shrink-0 ${active ? 'text-[#175CD3]' : 'text-[#52647A]'}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-[16px] font-semibold leading-snug">{item.label}</div>
                        {'sub' in item && item.sub && (
                          <div className="text-[15px] text-[#52647A] truncate">{item.sub}</div>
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
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-8 max-w-7xl mx-auto w-full">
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
