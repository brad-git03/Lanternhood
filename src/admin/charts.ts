import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartConfiguration,
  type ChartType,
} from 'chart.js';
import type { AdminAnalytics } from './types';

Chart.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
);

const PALETTE = {
  indigo: '#6366f1',
  indigoFill: 'rgba(99, 102, 241, 0.24)',
  sky: '#38bdf8',
  skyFill: 'rgba(56, 189, 248, 0.22)',
  emerald: '#10b981',
  emeraldFill: 'rgba(16, 185, 129, 0.24)',
  amber: '#f59e0b',
  amberFill: 'rgba(245, 158, 11, 0.24)',
  violet: '#a855f7',
  rose: '#f43f5e',
  slate: '#64748b',
  grid: 'rgba(148, 163, 184, 0.12)',
  tick: '#94a3b8',
  legend: '#cbd5e1',
};

const SERIES_COLORS = [
  PALETTE.indigo,
  PALETTE.sky,
  PALETTE.emerald,
  PALETTE.amber,
  PALETTE.violet,
  PALETTE.rose,
  '#14b8a6',
  '#ec4899',
];

function baseOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 280 },
    plugins: {
      legend: {
        labels: {
          color: PALETTE.legend,
          boxWidth: 10,
          boxHeight: 10,
          usePointStyle: true,
          pointStyle: 'circle' as const,
          font: { size: 11, family: 'Inter, system-ui, sans-serif' },
        },
      },
      tooltip: {
        backgroundColor: '#0f172a',
        titleColor: '#f8fafc',
        bodyColor: '#cbd5e1',
        borderColor: '#334155',
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
      },
    },
  };
}

export type RankChartMode = 'rank' | 'level';
export type EconomyChartMode = 'marks' | 'guild';

export class AdminChartsManager {
  private instances = new Map<string, Chart>();

  destroyAll(): void {
    for (const chart of this.instances.values()) {
      chart.destroy();
    }
    this.instances.clear();
  }

  private mount<T extends ChartType>(canvasId: string, config: ChartConfiguration<T>): void {
    const prev = this.instances.get(canvasId);
    if (prev) {
      prev.destroy();
      this.instances.delete(canvasId);
    }
    const el = document.getElementById(canvasId) as HTMLCanvasElement | null;
    if (!el) return;
    const chart = new Chart(el, config as ChartConfiguration);
    this.instances.set(canvasId, chart);
  }

  renderAll(
    analytics: AdminAnalytics,
    opts: { rankMode: RankChartMode; economyMode: EconomyChartMode },
  ): void {
    this.renderGrowthChart(analytics);
    this.renderRankOrLevelChart(analytics, opts.rankMode);
    this.renderFunnelChart(analytics);
    this.renderHeroCharts(analytics);
    this.renderEconomyChart(analytics, opts.economyMode);
    this.renderCohortChart(analytics);
  }

  renderGrowthChart(analytics: AdminAnalytics): void {
    const labels = analytics.signupsByDay.map((d) => d.label);
    const daily = analytics.signupsByDay.map((d) => d.signups);
    const cumulative = analytics.signupsByDay.map((d) => d.cumulative);

    this.mount('chart-growth', {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            type: 'bar',
            label: 'New Signups',
            data: daily,
            backgroundColor: PALETTE.indigo,
            borderRadius: 4,
            yAxisID: 'y',
          },
          {
            type: 'line',
            label: 'Total Accounts',
            data: cumulative,
            borderColor: PALETTE.sky,
            backgroundColor: PALETTE.skyFill,
            fill: true,
            tension: 0.3,
            pointRadius: 2.5,
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        ...baseOptions(),
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            ticks: { color: PALETTE.tick, font: { size: 11 }, maxRotation: 0 },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: PALETTE.tick, precision: 0, font: { size: 11 } },
            grid: { color: PALETTE.grid },
            title: { display: true, text: 'Daily', color: PALETTE.tick, font: { size: 10 } },
          },
          y1: {
            position: 'right',
            beginAtZero: true,
            ticks: { color: PALETTE.sky, precision: 0, font: { size: 11 } },
            grid: { drawOnChartArea: false },
            title: { display: true, text: 'Cumulative', color: PALETTE.sky, font: { size: 10 } },
          },
        },
      },
    });
  }

  renderRankOrLevelChart(analytics: AdminAnalytics, mode: RankChartMode): void {
    const items = mode === 'rank' ? analytics.adventurerRankDistribution : analytics.levelBuckets;
    const color = mode === 'rank' ? PALETTE.emerald : PALETTE.violet;

    this.mount('chart-rank-level', {
      type: 'bar',
      data: {
        labels: items.map((d) => d.label),
        datasets: [
          {
            label: mode === 'rank' ? 'Players at Rank' : 'Players in Level Bracket',
            data: items.map((d) => d.count),
            backgroundColor: color,
            borderRadius: 5,
          },
        ],
      },
      options: {
        ...baseOptions(),
        plugins: {
          ...baseOptions().plugins,
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { color: PALETTE.tick, font: { size: 11 } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: PALETTE.tick, precision: 0, font: { size: 11 } },
            grid: { color: PALETTE.grid },
          },
        },
      },
    });
  }

  renderFunnelChart(analytics: AdminAnalytics): void {
    const steps = analytics.progressionFunnel;
    this.mount('chart-funnel', {
      type: 'bar',
      data: {
        labels: steps.map((s) => s.label),
        datasets: [
          {
            label: 'Players',
            data: steps.map((s) => s.count),
            backgroundColor: steps.map((_, idx) =>
              idx < 3 ? PALETTE.sky : idx < 6 ? PALETTE.indigo : PALETTE.amber,
            ),
            borderRadius: 4,
          },
        ],
      },
      options: {
        ...baseOptions(),
        indexAxis: 'y',
        plugins: {
          ...baseOptions().plugins,
          legend: { display: false },
          tooltip: {
            ...baseOptions().plugins.tooltip,
            callbacks: {
              label: (ctx) => {
                const step = steps[ctx.dataIndex];
                return ` ${step.count} players (${step.pctOfTotal}% of registered)`;
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { color: PALETTE.tick, precision: 0, font: { size: 11 } },
            grid: { color: PALETTE.grid },
          },
          y: {
            ticks: { color: PALETTE.legend, font: { size: 11 } },
            grid: { display: false },
          },
        },
      },
    });
  }

  renderHeroCharts(analytics: AdminAnalytics): void {
    const starters = analytics.starterHeroCounts;
    this.mount('chart-starters', {
      type: 'doughnut',
      data: {
        labels: starters.length > 0 ? starters.map((s) => s.label) : ['No Data'],
        datasets: [
          {
            data: starters.length > 0 ? starters.map((s) => s.count) : [1],
            backgroundColor: starters.length > 0 ? starters.map((_, i) => SERIES_COLORS[i % SERIES_COLORS.length]) : ['#334155'],
            borderColor: '#12161f',
            borderWidth: 2,
          },
        ],
      },
      options: {
        ...baseOptions(),
        cutout: '62%',
        plugins: {
          ...baseOptions().plugins,
          legend: {
            position: 'bottom',
            labels: {
              color: PALETTE.legend,
              boxWidth: 9,
              padding: 10,
              font: { size: 11 },
            },
          },
        },
      },
    });

    const party = analytics.partyHeroCounts;
    this.mount('chart-party', {
      type: 'bar',
      data: {
        labels: party.map((p) => p.label),
        datasets: [
          {
            label: 'Active Parties',
            data: party.map((p) => p.count),
            backgroundColor: PALETTE.sky,
            borderRadius: 4,
          },
        ],
      },
      options: {
        ...baseOptions(),
        indexAxis: 'y',
        plugins: {
          ...baseOptions().plugins,
          legend: { display: false },
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { color: PALETTE.tick, precision: 0, font: { size: 10 } },
            grid: { color: PALETTE.grid },
          },
          y: {
            ticks: { color: PALETTE.legend, font: { size: 11 } },
            grid: { display: false },
          },
        },
      },
    });
  }

  renderEconomyChart(analytics: AdminAnalytics, mode: EconomyChartMode): void {
    const items = mode === 'marks' ? analytics.marksBrackets : analytics.guildWarRankDistribution;
    const color = mode === 'marks' ? PALETTE.amber : PALETTE.indigo;

    this.mount('chart-economy', {
      type: 'bar',
      data: {
        labels: items.map((d) => d.label),
        datasets: [
          {
            label: mode === 'marks' ? 'Players by Grave Marks' : 'Players by Guild War Tier',
            data: items.map((d) => d.count),
            backgroundColor: color,
            borderRadius: 5,
          },
        ],
      },
      options: {
        ...baseOptions(),
        plugins: {
          ...baseOptions().plugins,
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { color: PALETTE.tick, font: { size: 11 } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: PALETTE.tick, precision: 0, font: { size: 11 } },
            grid: { color: PALETTE.grid },
          },
        },
      },
    });
  }

  renderCohortChart(analytics: AdminAnalytics): void {
    const cohorts = analytics.cohorts;
    this.mount('chart-cohorts', {
      type: 'bar',
      data: {
        labels: cohorts.map((c) => c.weekLabel),
        datasets: [
          {
            label: 'Signups',
            data: cohorts.map((c) => c.signups),
            backgroundColor: PALETTE.slate,
            borderRadius: 4,
          },
          {
            label: 'Active 7d',
            data: cohorts.map((c) => c.active7d),
            backgroundColor: PALETTE.emerald,
            borderRadius: 4,
          },
          {
            label: 'Reached Ch. 3+',
            data: cohorts.map((c) => c.reachedCh3Plus),
            backgroundColor: PALETTE.indigo,
            borderRadius: 4,
          },
          {
            label: 'Crypt L1+',
            data: cohorts.map((c) => c.cryptClearedAny),
            backgroundColor: PALETTE.amber,
            borderRadius: 4,
          },
        ],
      },
      options: {
        ...baseOptions(),
        scales: {
          x: {
            ticks: { color: PALETTE.tick, font: { size: 11 } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: PALETTE.tick, precision: 0, font: { size: 11 } },
            grid: { color: PALETTE.grid },
          },
        },
      },
    });
  }
}
