import { useEffect, useRef } from 'react';
import Chart, { type ChartConfiguration } from 'chart.js/auto';

interface ChartCanvasProps {
  config: ChartConfiguration;
  heightClass?: string;
  darkMode?: boolean;
  ariaLabel: string;
}

export function ChartCanvas({ config, heightClass = 'h-64', darkMode = false, ariaLabel }: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const textColor = darkMode ? '#e7e5e4' : '#57534e';
    const gridColor = darkMode ? 'rgba(216, 162, 94, 0.14)' : 'rgba(91, 20, 25, 0.08)';

    const clonedConfig: ChartConfiguration = {
      ...config,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: {
              color: textColor,
              font: { family: "'DM Sans', sans-serif", size: 12 },
            },
          },
          ...(config.options?.plugins || {}),
        },
        ...(config.type !== 'pie' && config.type !== 'doughnut' && config.type !== 'radar'
          ? {
              scales: {
                x: {
                  ticks: { color: textColor, font: { size: 11 } },
                  grid: { color: gridColor },
                },
                y: {
                  ticks: { color: textColor, font: { size: 11 } },
                  grid: { color: gridColor },
                },
                ...(config.options && 'scales' in config.options ? (config.options.scales as object) : {}),
              },
            }
          : config.type === 'radar'
            ? {
                scales: {
                  r: {
                    angleLines: { color: gridColor },
                    grid: { color: gridColor },
                    pointLabels: { color: textColor, font: { size: 11 } },
                    ticks: { color: textColor, backdropColor: 'transparent', stepSize: 25 },
                    suggestedMin: 0,
                    suggestedMax: 100,
                  },
                },
              }
            : {}),
        ...config.options,
      },
    };

    chartRef.current = new Chart(canvas, clonedConfig);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [config, darkMode]);

  return (
    <div className={`relative w-full ${heightClass}`}>
      <canvas ref={canvasRef} aria-label={ariaLabel} role="img" />
    </div>
  );
}
