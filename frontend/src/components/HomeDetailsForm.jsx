import { useState } from 'react';

const NEIGHBORHOOD_OPTIONS = [
  { value: 'Blmngtn', label: 'Bloomington Heights' },
  { value: 'Blueste', label: 'Bluestem' },
  { value: 'BrDale', label: 'Briardale' },
  { value: 'BrkSide', label: 'Brookside' },
  { value: 'ClearCr', label: 'Clear Creek' },
  { value: 'CollgCr', label: 'College Creek' },
  { value: 'Crawfor', label: 'Crawford' },
  { value: 'Edwards', label: 'Edwards' },
  { value: 'Gilbert', label: 'Gilbert' },
  { value: 'IDOTRR', label: 'Iowa DOT and Rail Road' },
  { value: 'MeadowV', label: 'Meadow Village' },
  { value: 'Mitchel', label: 'Mitchell' },
  { value: 'NAmes', label: 'North Ames' },
  { value: 'NoRidge', label: 'Northridge' },
  { value: 'NPkVill', label: 'Northpark Villa' },
  { value: 'NridgHt', label: 'Northridge Heights' },
  { value: 'NWAmes', label: 'Northwest Ames' },
  { value: 'OldTown', label: 'Old Town' },
  { value: 'SWISU', label: 'South & West of Iowa State University' },
  { value: 'Sawyer', label: 'Sawyer' },
  { value: 'SawyerW', label: 'Sawyer West' },
  { value: 'Somerst', label: 'Somerset' },
  { value: 'StoneBr', label: 'Stone Brook' },
  { value: 'Timber', label: 'Timberland' },
  { value: 'Veenker', label: 'Veenker' },
];

const INITIAL_FORM_VALUES = {
  GrLivArea: '',
  BedroomAbvGr: '',
  FullBath: '',
  YearBuilt: '',
  OverallQual: '',
  GarageCars: '',
  Neighborhood: '',
};

const VALID_NEIGHBORHOODS = new Set(
  NEIGHBORHOOD_OPTIONS.map((option) => option.value)
);

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function parseAndValidateForm(values) {
  const fieldErrors = {};
  const currentYear = new Date().getFullYear();

  const parseInteger = (fieldName, label, min, max) => {
    const trimmed = String(values[fieldName]).trim();
    if (trimmed === '') {
      fieldErrors[fieldName] = `${label} is required.`;
      return null;
    }
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed)) {
      fieldErrors[fieldName] = `${label} must be a whole number.`;
      return null;
    }
    if (parsed < min || parsed > max) {
      fieldErrors[fieldName] = `${label} must be between ${min} and ${max}.`;
      return null;
    }
    return parsed;
  };

  const grLivAreaRaw = String(values.GrLivArea).trim();
  let grLivArea = null;
  if (grLivAreaRaw === '') {
    fieldErrors.GrLivArea = 'Living Area (sq ft) is required.';
  } else {
    const parsed = Number(grLivAreaRaw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      fieldErrors.GrLivArea = 'Living Area must be greater than 0.';
    } else {
      grLivArea = parsed;
    }
  }

  const bedroomAbvGr = parseInteger('BedroomAbvGr', 'Bedrooms', 0, 20);
  const fullBath = parseInteger('FullBath', 'Full Bathrooms', 0, 10);
  const yearBuilt = parseInteger('YearBuilt', 'Year Built', 1800, currentYear);
  const overallQual = parseInteger('OverallQual', 'Overall Quality', 1, 10);
  const garageCars = parseInteger('GarageCars', 'Garage (cars)', 0, 10);

  const neighborhood = String(values.Neighborhood || '').trim();
  if (!neighborhood || !VALID_NEIGHBORHOODS.has(neighborhood)) {
    fieldErrors.Neighborhood = 'Please select a valid neighborhood.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { payload: null, fieldErrors };
  }

  return {
    payload: {
      OverallQual: overallQual,
      GrLivArea: grLivArea,
      BedroomAbvGr: bedroomAbvGr,
      FullBath: fullBath,
      GarageCars: garageCars,
      YearBuilt: yearBuilt,
      Neighborhood: neighborhood,
    },
    fieldErrors: {},
  };
}

function HomeDetailsForm({
  onPredict,
  onValidationError,
  isLoading,
  prediction,
  errorMessage,
}) {
  const [formValues, setFormValues] = useState(INITIAL_FORM_VALUES);
  const [fieldErrors, setFieldErrors] = useState({});
  const currentYear = new Date().getFullYear();

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormValues((previous) => ({
      ...previous,
      [name]: value,
    }));
    if (fieldErrors[name]) {
      setFieldErrors((previous) => {
        const next = { ...previous };
        delete next[name];
        return next;
      });
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isLoading) return;

    const { payload, fieldErrors: nextErrors } = parseAndValidateForm(formValues);
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      onValidationError?.();
      return;
    }

    setFieldErrors({});
    onPredict(payload);
  };

  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  const activeApiError = !hasFieldErrors ? errorMessage : '';

  const getFieldProps = (name) => ({
    id: name,
    name,
    value: formValues[name],
    onChange: handleChange,
    'aria-invalid': Boolean(fieldErrors[name]) || undefined,
    'aria-describedby': fieldErrors[name] ? `${name}-error` : undefined,
    className:
      [
        fieldErrors[name] ? 'input-invalid' : '',
        name === 'Neighborhood' && !formValues.Neighborhood
          ? 'select-placeholder'
          : '',
      ]
        .filter(Boolean)
        .join(' ') || undefined,
  });

  return (
    <section className="form-card" aria-labelledby="home-details-heading">
      <h2 id="home-details-heading" className="card-heading">
        Home Details
      </h2>

      <form
        className="details-form"
        onSubmit={handleSubmit}
        noValidate
        autoComplete="off"
      >
        <div className="field-group">
          <label htmlFor="GrLivArea">Living Area (sq ft)</label>
          <input
            type="number"
            min="1"
            step="any"
            {...getFieldProps('GrLivArea')}
          />
          {fieldErrors.GrLivArea && (
            <span id="GrLivArea-error" className="field-error" role="alert">
              {fieldErrors.GrLivArea}
            </span>
          )}
        </div>

        <div className="field-row">
          <div className="field-group">
            <label htmlFor="BedroomAbvGr">Bedrooms</label>
            <input
              type="number"
              min="0"
              max="20"
              step="1"
              {...getFieldProps('BedroomAbvGr')}
            />
            {fieldErrors.BedroomAbvGr && (
              <span
                id="BedroomAbvGr-error"
                className="field-error"
                role="alert"
              >
                {fieldErrors.BedroomAbvGr}
              </span>
            )}
          </div>

          <div className="field-group">
            <label htmlFor="FullBath">Full Bathrooms</label>
            <input
              type="number"
              min="0"
              max="10"
              step="1"
              {...getFieldProps('FullBath')}
            />
            {fieldErrors.FullBath && (
              <span id="FullBath-error" className="field-error" role="alert">
                {fieldErrors.FullBath}
              </span>
            )}
          </div>
        </div>

        <div className="field-row">
          <div className="field-group">
            <label htmlFor="YearBuilt">Year Built</label>
            <input
              type="number"
              min="1800"
              max={currentYear}
              step="1"
              {...getFieldProps('YearBuilt')}
            />
            {fieldErrors.YearBuilt && (
              <span id="YearBuilt-error" className="field-error" role="alert">
                {fieldErrors.YearBuilt}
              </span>
            )}
          </div>

          <div className="field-group">
            <label htmlFor="OverallQual">Overall Quality</label>
            <input
              type="number"
              min="1"
              max="10"
              step="1"
              {...getFieldProps('OverallQual')}
            />
            {fieldErrors.OverallQual && (
              <span id="OverallQual-error" className="field-error" role="alert">
                {fieldErrors.OverallQual}
              </span>
            )}
          </div>
        </div>

        <div className="field-group">
          <label htmlFor="GarageCars">Garage (cars)</label>
          <input
            type="number"
            min="0"
            max="10"
            step="1"
            {...getFieldProps('GarageCars')}
          />
          {fieldErrors.GarageCars && (
            <span id="GarageCars-error" className="field-error" role="alert">
              {fieldErrors.GarageCars}
            </span>
          )}
        </div>

        <div className="field-group">
          <label htmlFor="Neighborhood">Neighborhood</label>
          <select {...getFieldProps('Neighborhood')}>
            <option value="">Select Neighborhood</option>
            {NEIGHBORHOOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {fieldErrors.Neighborhood && (
            <span id="Neighborhood-error" className="field-error" role="alert">
              {fieldErrors.Neighborhood}
            </span>
          )}
        </div>

        <button
          type="submit"
          className="predict-button"
          disabled={isLoading}
          aria-busy={isLoading}
        >
          {isLoading ? 'Predicting...' : 'Predict Price'}
        </button>
      </form>

      {activeApiError && (
        <div className="form-error" role="alert">
          {activeApiError}
        </div>
      )}

      {prediction && !activeApiError && !hasFieldErrors && (
        <div className="prediction-result" aria-live="polite">
          <h3 className="prediction-result-title">Predicted House Price</h3>
          <div className="prediction-row">
            <span className="prediction-currency">USD</span>
            <span className="prediction-value">
              {usdFormatter.format(prediction.predicted_price_usd)}
            </span>
          </div>
          <div className="prediction-row">
            <span className="prediction-currency">INR</span>
            <span className="prediction-value">
              {inrFormatter.format(prediction.predicted_price_inr)}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

export default HomeDetailsForm;
