const RAW_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000';
const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function formatApiError(status, data) {
  if (status >= 500) {
    if (status === 503 && typeof data?.error === 'string' && data.error.trim()) {
      return data.error;
    }
    return 'The server encountered an error while predicting the price. Please try again.';
  }

  if (data && typeof data === 'object') {
    if (data.details && typeof data.details === 'object') {
      const messages = Object.values(data.details).filter(
        (msg) => typeof msg === 'string' && msg.trim()
      );
      if (messages.length > 0) {
        return messages.join(' ');
      }
    }

    if (typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
  }

  return `Request failed with status ${status}. Please check your inputs and try again.`;
}

export async function predictHousePrice(propertyDetails) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/api/predict`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(propertyDetails),
    });
  } catch {
    throw new Error(
      'Unable to connect to the prediction server. Please make sure the backend is running.'
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(formatApiError(response.status, null));
    }
    throw new Error('Received an unexpected response from the server.');
  }

  if (!response.ok) {
    const error = new Error(formatApiError(response.status, data));
    error.status = response.status;
    error.details = data?.details || null;
    throw error;
  }

  if (
    !data ||
    typeof data !== 'object' ||
    data.success !== true ||
    !isFiniteNumber(data.predicted_price_usd) ||
    !isFiniteNumber(data.predicted_price_inr) ||
    !isFiniteNumber(data.exchange_rate)
  ) {
    throw new Error('Received an unexpected response format from the server.');
  }

  return data;
}

function isValidGraphPoint(point) {
  return (
    point &&
    typeof point === 'object' &&
    isFiniteNumber(point.actual_price) &&
    isFiniteNumber(point.predicted_price)
  );
}

function isValidMetrics(metrics) {
  return (
    metrics &&
    typeof metrics === 'object' &&
    isFiniteNumber(metrics.mae) &&
    isFiniteNumber(metrics.rmse) &&
    isFiniteNumber(metrics.r2_score)
  );
}

export async function getGraphData() {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/api/graph-data`, {
      method: 'GET',
    });
  } catch {
    throw new Error(
      'Unable to load chart data. Please make sure the backend server is running.'
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(formatApiError(response.status, null));
    }
    throw new Error('Received an unexpected graph data response from the server.');
  }

  if (!response.ok) {
    const error = new Error(
      response.status >= 500 && response.status !== 503
        ? 'The server encountered an error while loading chart data. Please try again.'
        : formatApiError(response.status, data)
    );
    error.status = response.status;
    throw error;
  }

  if (
    !data ||
    typeof data !== 'object' ||
    data.success !== true ||
    !Array.isArray(data.graph_data) ||
    data.graph_data.length === 0 ||
    !data.graph_data.every(isValidGraphPoint) ||
    !isValidMetrics(data.metrics)
  ) {
    throw new Error('Received an unexpected graph data format from the server.');
  }

  return data;
}
