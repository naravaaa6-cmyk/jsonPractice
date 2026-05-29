public class ErrorResponse {
    
    public String errorCode;
    public String message;
    public List<Detail> details;
    public Datetime timestamp;
    
    public class Detail {
        public String field;
        public String issue;
    }
}