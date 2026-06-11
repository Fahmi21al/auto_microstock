import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Calendar, Loader2, AlertTriangle, Palette, Tag, Lightbulb, ImageIcon, PenTool, Globe } from 'lucide-react';
import {
  fetchHolidays,
  fetchMultiCountryHolidays,
  getHolidayTypeColor,
  getHolidayTypeBadge,
  generateContentRecommendation,
  COUNTRIES,
  type Holiday,
  type ContentRecommendation,
} from '@/services/calendarificService';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

export default function HolidayCalendar() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [country, setCountry] = useState('INTL');
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [recommendation, setRecommendation] = useState<ContentRecommendation | null>(null);
  const [selectedHolidays, setSelectedHolidays] = useState<Holiday[]>([]);

  const loadHolidays = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let data: Holiday[];
      if (country === 'INTL') {
        data = await fetchMultiCountryHolidays(year, month + 1);
      } else {
        data = await fetchHolidays(year, month + 1, country);
      }
      setHolidays(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load holidays');
      setHolidays([]);
    } finally {
      setLoading(false);
    }
  }, [year, month, country]);

  useEffect(() => {
    loadHolidays();
    setSelectedDay(null);
    setRecommendation(null);
    setSelectedHolidays([]);
  }, [loadHolidays]);

  const goToPrevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
  };

  const goToNextMonth = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
  };

  const goToToday = () => {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
  };

  // Build holiday map: day -> holidays[]
  const holidayMap = new Map<number, Holiday[]>();
  holidays.forEach(h => {
    const d = h.date.datetime.day;
    if (!holidayMap.has(d)) holidayMap.set(d, []);
    holidayMap.get(d)!.push(h);
  });

  const handleDayClick = (day: number) => {
    const dayHolidays = holidayMap.get(day) || [];
    if (dayHolidays.length === 0 && selectedDay === day) {
      setSelectedDay(null);
      setSelectedHolidays([]);
      setRecommendation(null);
      return;
    }
    setSelectedDay(day);
    setSelectedHolidays(dayHolidays);
    if (dayHolidays.length > 0) {
      setRecommendation(generateContentRecommendation(dayHolidays[0]));
    } else {
      setRecommendation(null);
    }
  };

  // Calendar grid calculations
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfWeek(year, month);
  const prevMonthDays = getDaysInMonth(year, month === 0 ? 11 : month - 1);

  const isToday = (day: number) =>
    day === today.getDate() && month === today.getMonth() && year === today.getFullYear();

  const totalHolidays = holidays.length;
  const nationalCount = holidays.filter(h => h.type.some(t => t.toLowerCase().includes('national') || t.toLowerCase().includes('public'))).length;
  const countriesInData = new Set(holidays.map(h => h.country).filter(Boolean));

  return (
    <div className="cal-root">
      {/* Section Header */}
      <div className="cal-section-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Calendar style={{ width: '14px', height: '14px', color: 'var(--color-text-muted)' }} />
          <h3 className="cal-section-title">Holiday Calendar</h3>
        </div>
        <div className="cal-badge-row">
          {country === 'INTL' && (
            <span className="cal-mini-badge" style={{ backgroundColor: 'rgba(139,92,246,0.1)', color: '#8B5CF6' }}>
              <Globe style={{ width: '10px', height: '10px', display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
              {countriesInData.size} countries
            </span>
          )}
          <span className="cal-mini-badge" style={{ backgroundColor: 'var(--color-accent-light)', color: 'var(--color-accent)' }}>
            {totalHolidays} events
          </span>
          {nationalCount > 0 && (
            <span className="cal-mini-badge" style={{ backgroundColor: 'rgba(239,68,68,0.1)', color: '#EF4444' }}>
              {nationalCount} national
            </span>
          )}
        </div>
      </div>

      {/* Calendar Card - full width */}
      <div className="cal-left card">
        {/* Country Selector */}
        <div className="cal-country-bar">
          <button
            className={`cal-country-chip ${country === 'INTL' ? 'cal-country-chip-active' : ''}`}
            onClick={() => setCountry('INTL')}
          >
            🌍 International
          </button>
          {COUNTRIES.slice(0, 8).map(c => (
            <button
              key={c.code}
              className={`cal-country-chip ${country === c.code ? 'cal-country-chip-active' : ''}`}
              onClick={() => setCountry(c.code)}
            >
              {c.flag} {c.name}
            </button>
          ))}
          <select
            className="cal-country-more"
            value=""
            onChange={e => { if (e.target.value) setCountry(e.target.value); }}
          >
            <option value="">More...</option>
            {COUNTRIES.slice(8).map(c => (
              <option key={c.code} value={c.code}>
                {c.flag} {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Navigation */}
        <div className="cal-nav">
          <button className="cal-nav-btn" onClick={goToPrevMonth} aria-label="Previous month">
            <ChevronLeft style={{ width: '18px', height: '18px' }} />
          </button>

          <div className="cal-nav-center">
            <select
              className="cal-select"
              value={month}
              onChange={e => setMonth(Number(e.target.value))}
            >
              {MONTHS.map((m, i) => (
                <option key={i} value={i}>{m}</option>
              ))}
            </select>
            <select
              className="cal-select cal-select-year"
              value={year}
              onChange={e => setYear(Number(e.target.value))}
            >
              {Array.from({ length: 11 }, (_, i) => today.getFullYear() - 3 + i).map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <button className="cal-today-btn" onClick={goToToday}>Today</button>
          </div>

          <button className="cal-nav-btn" onClick={goToNextMonth} aria-label="Next month">
            <ChevronRight style={{ width: '18px', height: '18px' }} />
          </button>
        </div>

        {/* Day headers */}
        <div className="cal-grid cal-day-headers">
          {DAYS.map(d => (
            <div key={d} className="cal-day-header">{d}</div>
          ))}
        </div>

        {/* Calendar Cells */}
        {loading ? (
          <div className="cal-loading">
            <Loader2 className="animate-spin-slow" style={{ width: '24px', height: '24px', color: 'var(--color-accent)' }} />
            <span>{country === 'INTL' ? 'Loading international holidays...' : 'Loading holidays...'}</span>
          </div>
        ) : error ? (
          <div className="cal-error">
            <AlertTriangle style={{ width: '20px', height: '20px', color: 'var(--color-warning)' }} />
            <span>{error}</span>
            <button className="cal-retry-btn" onClick={loadHolidays}>Retry</button>
          </div>
        ) : (
          <div className="cal-grid cal-cells">
            {/* Previous month filler days */}
            {Array.from({ length: firstDay }, (_, i) => (
              <div key={`prev-${i}`} className="cal-cell cal-cell-dim">
                <span className="cal-cell-num">{prevMonthDays - firstDay + 1 + i}</span>
              </div>
            ))}

            {/* Current month days */}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1;
              const dayHolidays = holidayMap.get(day) || [];
              const hasHoliday = dayHolidays.length > 0;
              const isSel = selectedDay === day;
              const isTod = isToday(day);

              return (
                <div
                  key={day}
                  className={`cal-cell ${hasHoliday ? 'cal-cell-holiday' : ''} ${isSel ? 'cal-cell-selected' : ''} ${isTod ? 'cal-cell-today' : ''}`}
                  onClick={() => handleDayClick(day)}
                  role="button"
                  tabIndex={0}
                >
                  <span className="cal-cell-num">{day}</span>
                  {hasHoliday && (
                    <div className="cal-dots">
                      {dayHolidays.slice(0, 3).map((h, idx) => (
                        <span
                          key={idx}
                          className="cal-dot"
                          style={{ backgroundColor: getHolidayTypeColor(h.type) }}
                        />
                      ))}
                      {dayHolidays.length > 3 && (
                        <span className="cal-dot-more">+{dayHolidays.length - 3}</span>
                      )}
                    </div>
                  )}
                  {hasHoliday && dayHolidays.length === 1 && (
                    <span className="cal-cell-label">{dayHolidays[0].name.length > 14 ? dayHolidays[0].name.slice(0, 14) + '…' : dayHolidays[0].name}</span>
                  )}
                  {hasHoliday && dayHolidays.length > 1 && (
                    <span className="cal-cell-label">{dayHolidays.length} events</span>
                  )}
                </div>
              );
            })}

            {/* Next month filler days */}
            {Array.from({ length: (7 - ((firstDay + daysInMonth) % 7)) % 7 }, (_, i) => (
              <div key={`next-${i}`} className="cal-cell cal-cell-dim">
                <span className="cal-cell-num">{i + 1}</span>
              </div>
            ))}
          </div>
        )}

        {/* Legend */}
        <div className="cal-legend">
          <div className="cal-legend-item"><span className="cal-dot" style={{ backgroundColor: '#EF4444' }} /> National</div>
          <div className="cal-legend-item"><span className="cal-dot" style={{ backgroundColor: '#8B5CF6' }} /> Religious</div>
          <div className="cal-legend-item"><span className="cal-dot" style={{ backgroundColor: '#F59E0B' }} /> Observance</div>
          <div className="cal-legend-item"><span className="cal-dot" style={{ backgroundColor: '#10B981' }} /> Local</div>
        </div>
      </div>

      {/* Detail Panel — below calendar, full width */}
      {selectedDay && selectedHolidays.length > 0 ? (
        <div className="cal-detail-below animate-fade-in">
          {/* Header row */}
          <div className="cal-detail-header-row">
            <div className="cal-detail-date card">
              <div className="cal-detail-date-num">{selectedDay}</div>
              <div>
                <div className="cal-detail-date-month">{MONTHS[month]} {year}</div>
                <div className="cal-detail-date-count">{selectedHolidays.length} holiday{selectedHolidays.length > 1 ? 's' : ''}</div>
              </div>
            </div>
          </div>

          {/* Holiday cards + Recommendations in grid */}
          <div className="cal-detail-grid">
            {/* Left: Holiday cards list */}
            <div className="cal-detail-holidays">
              {selectedHolidays.map((h, idx) => {
                const badge = getHolidayTypeBadge(h.type);
                return (
                  <div key={idx} className="cal-holiday-card card">
                    <div className="cal-holiday-card-header">
                      <div className="cal-holiday-icon" style={{ backgroundColor: `${badge.color}15`, color: badge.color }}>
                        <Lightbulb style={{ width: '16px', height: '16px' }} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <h4 className="cal-holiday-name">{h.name}</h4>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span className="cal-type-badge" style={{ backgroundColor: `${badge.color}18`, color: badge.color }}>
                            {badge.label}
                          </span>
                          {h.countryFlag && (
                            <span className="cal-country-badge">
                              {h.countryFlag} {h.countryName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {h.description && (
                      <p className="cal-holiday-desc">{h.description}</p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right: Content Recommendations */}
            {recommendation && (
              <div className="cal-recommendations card">
                <h4 className="cal-rec-title">
                  <Palette style={{ width: '14px', height: '14px' }} />
                  Content Recommendations
                </h4>
                <p className="cal-rec-subtitle">Suggested content for microstock creation</p>

                <div className="cal-rec-section">
                  <h5 className="cal-rec-section-title">
                    <PenTool style={{ width: '13px', height: '13px', color: '#8B5CF6' }} />
                    Vector &amp; Illustration Ideas
                  </h5>
                  <ul className="cal-rec-list">
                    {recommendation.vectorIdeas.map((idea, i) => (
                      <li key={i} className="cal-rec-item">
                        <span className="cal-rec-bullet" style={{ backgroundColor: '#8B5CF6' }} />
                        {idea}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="cal-rec-section">
                  <h5 className="cal-rec-section-title">
                    <ImageIcon style={{ width: '13px', height: '13px', color: '#3B82F6' }} />
                    Photo &amp; Image Ideas
                  </h5>
                  <ul className="cal-rec-list">
                    {recommendation.imageIdeas.map((idea, i) => (
                      <li key={i} className="cal-rec-item">
                        <span className="cal-rec-bullet" style={{ backgroundColor: '#3B82F6' }} />
                        {idea}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="cal-rec-section">
                  <h5 className="cal-rec-section-title">
                    <Tag style={{ width: '13px', height: '13px', color: '#10B981' }} />
                    Relevant Keywords
                  </h5>
                  <div className="cal-tag-cloud">
                    {recommendation.keywords.map((kw, i) => (
                      <span key={i} className="cal-tag">{kw}</span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Holiday list below calendar when nothing selected */
        holidays.length > 0 && !loading && (
          <div className="cal-month-overview card">
            <h5 className="cal-month-list-title">
              {country === 'INTL' ? '🌍 International holidays this month' : "This month's holidays"} — click a date above for details
            </h5>
            <div className="cal-month-list-grid">
              {holidays.slice(0, 12).map((h, i) => {
                const badge = getHolidayTypeBadge(h.type);
                return (
                  <div
                    key={i}
                    className="cal-month-list-item"
                    onClick={() => handleDayClick(h.date.datetime.day)}
                    role="button"
                    tabIndex={0}
                  >
                    <span className="cal-month-list-day">{h.date.datetime.day}</span>
                    {h.countryFlag && country === 'INTL' && (
                      <span className="cal-month-list-flag" title={h.countryName}>{h.countryFlag}</span>
                    )}
                    <span className="cal-month-list-name">{h.name}</span>
                    <span className="cal-type-badge-sm" style={{ backgroundColor: `${badge.color}18`, color: badge.color }}>
                      {badge.label}
                    </span>
                  </div>
                );
              })}
            </div>
            {holidays.length > 12 && (
              <p className="cal-month-list-more">+{holidays.length - 12} more events</p>
            )}
          </div>
        )
      )}
    </div>
  );
}
