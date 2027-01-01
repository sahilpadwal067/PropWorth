import { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';
import Header from './components/Header.jsx';
import HomeDetailsForm from './components/HomeDetailsForm.jsx';
import PredictionChart from './components/PredictionChart.jsx';
import { getGraphData, predictHousePrice } from './services/api.js';

function App() {
  const [prediction, setPrediction] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [showChart, setShowChart] = useState(false);
  const [graphData, setGraphData] = useState([]);
  const [isGraphLoading, setIsGraphLoading] = useState(false);
  const [graphError, setGraphError] = useState('');

  const predictRequestIdRef = useRef(0);
  const graphRequestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      predictRequestIdRef.current += 1;
      graphRequestIdRef.current += 1;
    };
  }, []);

  const resetGraphState = useCallback(() => {
    graphRequestIdRef.current += 1;
    setShowChart(false);
    setGraphData([]);
    setIsGraphLoading(false);
    setGraphError('');
  }, []);

  const loadGraphData = useCallback(async () => {
    const requestId = ++graphRequestIdRef.current;
    setShowChart(true);
    setIsGraphLoading(true);
    setGraphError('');
    setGraphData([]);

    try {
      const result = await getGraphData();
      if (requestId !== graphRequestIdRef.current) return;
      setGraphData(result.graph_data);
    } catch (error) {
      if (requestId !== graphRequestIdRef.current) return;
      setGraphData([]);
      setGraphError(
        error.message || 'Unable to load chart data right now.'
      );
    } finally {
      if (requestId === graphRequestIdRef.current) {
        setIsGraphLoading(false);
      }
    }
  }, []);

  const handleValidationError = useCallback(() => {
    predictRequestIdRef.current += 1;
    setPrediction(null);
    setErrorMessage('');
    setIsLoading(false);
    resetGraphState();
  }, [resetGraphState]);

  const handlePredict = async (payload) => {
    if (isLoading) return;

    const requestId = ++predictRequestIdRef.current;
    graphRequestIdRef.current += 1;
    setIsLoading(true);
    setErrorMessage('');

    try {
      const result = await predictHousePrice(payload);
      if (requestId !== predictRequestIdRef.current) return;
      setPrediction(result);
      setIsLoading(false);
      loadGraphData();
    } catch (error) {
      if (requestId !== predictRequestIdRef.current) return;
      setPrediction(null);
      resetGraphState();
      setErrorMessage(
        error.message || 'Unable to generate a prediction right now.'
      );
      setIsLoading(false);
    }
  };

  return (
    <div className="page-shell">
      <Header />

      <main
        className={`dashboard-panel${showChart ? '' : ' dashboard-panel--single'}`}
      >
        <HomeDetailsForm
          onPredict={handlePredict}
          onValidationError={handleValidationError}
          isLoading={isLoading}
          prediction={prediction}
          errorMessage={errorMessage}
        />
        {showChart && (
          <PredictionChart
            graphData={graphData}
            isLoading={isGraphLoading}
            errorMessage={graphError}
            onRetry={loadGraphData}
            userPredictedPrice={prediction?.predicted_price_usd ?? null}
          />
        )}
      </main>
    </div>
  );
}

export default App;
