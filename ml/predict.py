
import pandas as pd
import pickle

with open("models/xgboost_model.pkl", "rb") as file:
    model = pickle.load(file)

with open("models/preprocessor.pkl", "rb") as file:
    preprocessor = pickle.load(file)

df = pd.read_csv("dataset/train.csv")

feature_columns = df.drop(columns=["SalePrice", "Id"]).columns

input_data = pd.DataFrame(
    [{column: None for column in feature_columns}]
)

print("\nPropWorth House Price Prediction")
print("--------------------------------")

input_data["OverallQual"] = int(input("Overall Quality (1-10): "))
input_data["GrLivArea"] = float(input("Living Area (sq ft): "))
input_data["BedroomAbvGr"] = int(input("Number of Bedrooms: "))
input_data["FullBath"] = int(input("Number of Bathrooms: "))
input_data["GarageCars"] = int(input("Garage Capacity: "))
input_data["YearBuilt"] = int(input("Year Built: "))
input_data["Neighborhood"] = input("Neighborhood: ")

processed_input = preprocessor.transform(input_data)

prediction = model.predict(processed_input)

exchange_rate = 93.77

price_usd = prediction[0]
price_inr = price_usd * exchange_rate

print("PropWorth Prediction Result")
print("Price in USD: ${:,.2f}".format(price_usd))
print("Price in INR: ₹{:,.2f}".format(price_inr))
print("Price in Crores: ₹{:.2f} Crore".format(price_inr / 10000000))

