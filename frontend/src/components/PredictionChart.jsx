import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from 'recharts';

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const CHART_MARGIN = { top: 18, right: 18, bottom: 18, left: 16 };
const Y_AXIS_WIDTH = 58;
const X_AXIS_HEIGHT = 56;
// Note: margin.left + margin.right + Y_AXIS_WIDTH (92) ===
//       margin.top + margin.bottom + X_AXIS_HEIGHT (92)
// Combined with aspect-ratio: 1/1 and identical X/Y domains, this guarantees
// a true 45-degree Perfect Prediction diagonal across all viewport sizes.

function formatAxisTick(value) {
  if (value === 0) return '$0';
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `$${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    const thousands = value / 1_000;
    return `$${Number.isInteger(thousands) ? thousands : thousands.toFixed(0)}k`;
  }
  return `$${value}`;
}

function computeAxisScale(graphData, userPredictedPrice) {
  let rawMin = Infinity;
  let rawMax = -Infinity;

  for (const point of graphData) {
    if (point.actual_price < rawMin) rawMin = point.actual_price;
    if (point.actual_price > rawMax) rawMax = point.actual_price;
    if (point.predicted_price < rawMin) rawMin = point.predicted_price;
    if (point.predicted_price > rawMax) rawMax = point.predicted_price;
  }

  if (
    typeof userPredictedPrice === 'number' &&
    Number.isFinite(userPredictedPrice)
  ) {
    if (userPredictedPrice < rawMin) rawMin = userPredictedPrice;
    if (userPredictedPrice > rawMax) rawMax = userPredictedPrice;
  }

  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    return {
      domain: [0, 100000],
      ticks: [0, 25000, 50000, 75000, 100000],
    };
  }

  const span = Math.max(rawMax - rawMin, 1000);
  const paddedMin = rawMin - span * 0.04;
  const paddedMax = rawMax + span * 0.04;

  const roughStep =
    Math.max(paddedMax - Math.max(0, paddedMin), 1000) / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;
  let niceStep = magnitude;
  if (normalized > 5) niceStep = 10 * magnitude;
  else if (normalized > 2) niceStep = 5 * magnitude;
  else if (normalized > 1) niceStep = 2 * magnitude;

  const axisMin =
    paddedMin <= niceStep * 0.5
      ? 0
      : Math.max(0, Math.floor(paddedMin / niceStep) * niceStep);
  const axisMax = Math.ceil(paddedMax / niceStep) * niceStep;

  const ticks = [];
  for (
    let value = axisMin;
    value <= axisMax + niceStep * 0.001;
    value += niceStep
  ) {
    ticks.push(Math.round(value));
  }

  return { domain: [axisMin, axisMax], ticks };
}

function renderDataPoint({ cx, cy }) {
  if (cx === undefined || cy === undefined) return null;
  return <circle cx={cx} cy={cy} r={3.2} fill="#8E8CD8" fillOpacity={0.85} />;
}

function ChartTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="chart-tooltip">
      <div>Actual Price: {usdFormatter.format(point.actual_price)}</div>
      <div>Predicted Price: {usdFormatter.format(point.predicted_price)}</div>
    </div>
  );
}

function UserPredictionLabel({ viewBox, value, onHoverChange }) {
  if (!viewBox) return null;
  const { x, y, width } = viewBox;
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(width)
  ) {
    return null;
  }

  const labelOffsetY = y < 26 ? 15 : -8;
  const formattedPrice = usdFormatter.format(value);
  const markerPoints = `${x},${y - 5.5} ${x + 6.5},${y} ${x},${y + 5.5} ${x - 6.5},${y}`;

  const handleShow = () => {
    onHoverChange({
      visible: true,
      x: x + width / 2,
      y,
    });
  };

  const handleHide = () => {
    onHoverChange(null);
  };

  return (
    <g
      className="user-prediction-indicator"
      role="group"
      tabIndex={0}
      aria-label={`Your Predicted Price: ${formattedPrice}. Actual sale price is unknown.`}
      onMouseEnter={handleShow}
      onMouseLeave={handleHide}
      onFocus={handleShow}
      onBlur={handleHide}
    >
      <line
        x1={x}
        y1={y}
        x2={x + width}
        y2={y}
        stroke="transparent"
        strokeWidth={16}
        style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
      />
      <polygon
        points={markerPoints}
        fill="#EA580C"
        stroke="#FFFFFF"
        strokeWidth={1.5}
      />
      <text
        x={x + width - 4}
        y={y + labelOffsetY}
        textAnchor="end"
        className="user-prediction-svg-label"
      >
        Your Predicted Price
      </text>
    </g>
  );
}

function PredictionChart({
  graphData = [],
  isLoading = false,
  errorMessage = '',
  onRetry,
  userPredictedPrice = null,
}) {
  const [userTooltip, setUserTooltip] = useState(null);

  const hasUserPrediction =
    typeof userPredictedPrice === 'number' &&
    Number.isFinite(userPredictedPrice);

  useEffect(() => {
    setUserTooltip(null);
  }, [userPredictedPrice, isLoading, errorMessage]);

  const { domain, ticks } = useMemo(
    () => computeAxisScale(graphData, hasUserPrediction ? userPredictedPrice : null),
    [graphData, hasUserPrediction, userPredictedPrice]
  );

  const [axisMin, axisMax] = domain;
  const formattedUserPrice = hasUserPrediction
    ? usdFormatter.format(userPredictedPrice)
    : '';

  return (
    <section className="chart-section" aria-labelledby="chart-heading">
      <div className="chart-header">
        <h2 id="chart-heading" className="card-heading">
          Predicted vs Actual
        </h2>
        {!isLoading && !errorMessage && graphData.length > 0 && (
          <span className="chart-subtitle">
            {graphData.length} validation samples (USD)
          </span>
        )}
      </div>

      {!isLoading && !errorMessage && graphData.length > 0 && (
        <ul className="chart-legend" aria-label="Chart legend">
          <li className="legend-item">
            <span
              className="legend-swatch legend-swatch--dot"
              aria-hidden="true"
            />
            <span>Validation Predictions</span>
          </li>
          <li className="legend-item">
            <span
              className="legend-swatch legend-swatch--dashed"
              aria-hidden="true"
            />
            <span>Perfect Prediction</span>
          </li>
          {hasUserPrediction && (
            <li className="legend-item">
              <span
                className="legend-swatch legend-swatch--user"
                aria-hidden="true"
              />
              <span>Your Predicted Price</span>
            </li>
          )}
        </ul>
      )}

      <div className="chart-wrapper">
        {isLoading ? (
          <div className="chart-state" role="status" aria-live="polite">
            <span className="chart-state-text">Loading validation data...</span>
          </div>
        ) : errorMessage ? (
          <div className="chart-state chart-state-error" role="alert">
            <p className="chart-error-text">{errorMessage}</p>
            {onRetry && (
              <button
                type="button"
                className="chart-retry-button"
                onClick={onRetry}
                aria-label="Retry loading chart data"
              >
                Retry
              </button>
            )}
          </div>
        ) : graphData.length > 0 ? (
          <div
            className="chart-canvas"
            role="region"
            aria-label={`Scatter plot comparing actual and predicted sale prices for ${graphData.length} validation houses with a 45-degree perfect prediction line${
              hasUserPrediction
                ? ` and your predicted price at ${formattedUserPrice}`
                : ''
            }`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={CHART_MARGIN}>
                <XAxis
                  type="number"
                  dataKey="actual_price"
                  name="Actual House Price"
                  domain={[axisMin, axisMax]}
                  ticks={ticks}
                  tickFormatter={(value) =>
                    value === 0 ? '' : formatAxisTick(value)
                  }
                  tick={{ fill: '#595959', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: '#D4D3D0', strokeWidth: 1.25 }}
                  height={X_AXIS_HEIGHT}
                  label={{
                    value: 'Actual House Price (USD)',
                    position: 'insideBottom',
                    offset: -2,
                    fill: '#4A4A4A',
                    fontSize: 12,
                    fontWeight: 500,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="predicted_price"
                  name="Predicted House Price"
                  domain={[axisMin, axisMax]}
                  ticks={ticks}
                  tickFormatter={formatAxisTick}
                  tick={{ fill: '#595959', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: '#D4D3D0', strokeWidth: 1.25 }}
                  width={Y_AXIS_WIDTH}
                  label={{
                    value: 'Predicted House Price (USD)',
                    angle: -90,
                    position: 'insideLeft',
                    offset: -4,
                    style: { textAnchor: 'middle' },
                    fill: '#4A4A4A',
                    fontSize: 12,
                    fontWeight: 500,
                  }}
                />
                <Tooltip
                  cursor={false}
                  content={<ChartTooltip />}
                  wrapperStyle={{
                    visibility: userTooltip?.visible ? 'hidden' : undefined,
                  }}
                />
                <ReferenceLine
                  segment={[
                    { x: axisMin, y: axisMin },
                    { x: axisMax, y: axisMax },
                  ]}
                  stroke="#2563EB"
                  strokeDasharray="6 5"
                  strokeWidth={1.5}
                  className="perfect-prediction-line"
                />
                <Scatter
                  name="Validation Predictions"
                  data={graphData}
                  shape={renderDataPoint}
                  isAnimationActive={false}
                />
                {hasUserPrediction && (
                  <ReferenceLine
                    y={userPredictedPrice}
                    stroke="#EA580C"
                    strokeWidth={2.25}
                    className="user-prediction-line"
                    label={
                      <UserPredictionLabel
                        value={userPredictedPrice}
                        onHoverChange={setUserTooltip}
                      />
                    }
                  />
                )}
              </ScatterChart>
            </ResponsiveContainer>

            {hasUserPrediction && userTooltip?.visible && (
              <div
                className={`chart-tooltip chart-tooltip-user${
                  userTooltip.y < 84 ? ' chart-tooltip-user--below' : ''
                }`}
                role="tooltip"
                style={{
                  left: `${userTooltip.x}px`,
                  top: `${userTooltip.y}px`,
                }}
              >
                <div className="chart-tooltip-user-title">
                  Your Predicted Price
                </div>
                <div className="chart-tooltip-user-value">
                  {formattedUserPrice}
                </div>
                <div className="chart-tooltip-user-note">
                  Actual sale price not yet known
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {!isLoading && !errorMessage && graphData.length > 0 && (
        <p className="chart-interpretation">
          Above line: overprediction · Below line: underprediction · Closer to
          line: more accurate
        </p>
      )}
    </section>
  );
}

export default PredictionChart;
