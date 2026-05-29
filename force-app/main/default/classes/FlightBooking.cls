public class FlightBooking {
    
    public String bookingId;
    public Passenger passenger;
    public Flight flight;
    public Price price;
    
    public class Passenger {
        public String firstName;
        public String lastName;
        public String passportNumber;
    }
    
    public class Flight {
        public String fromLocation;
        public String toLocation;
        public Datetime departureTime;
        public Datetime arrivalTime;
    }
    
    public class Price {
        public Decimal amount;
        public String currencyCode;
    }
    
    public static FlightBooking parse(String jsonText) {
        jsonText = jsonText.replace('"from"', '"fromLocation"');
        jsonText = jsonText.replace('"to"', '"toLocation"');
        jsonText = jsonText.replace('"currency"', '"currencyCode"');
        
        return (FlightBooking) JSON.deserialize(jsonText, FlightBooking.class);
    }
}