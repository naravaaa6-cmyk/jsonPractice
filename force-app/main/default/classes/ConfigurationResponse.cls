public class ConfigurationResponse {
    
    public String environment;
    public Features features;
    public String lastUpdatedBy;
    public Datetime lastUpdatedAt;
    
    public class Features {
        public Boolean enablePayments;
        public Boolean enableNotifications;
        public Boolean enableBetaUI;
    }
}