package com.studentlifeos.engine.calculator;

/**
 * Structured model representing BMR, TDEE, and calorie target calculation results.
 */
public class CalorieResult {
    private final long bmr;
    private final long tdee;
    private final long maintenanceCalories;
    private final long moderateDeficitCalories;
    private final long moderateSurplusCalories;

    public CalorieResult(long bmr, long tdee, long maintenanceCalories, long moderateDeficitCalories, long moderateSurplusCalories) {
        this.bmr = bmr;
        this.tdee = tdee;
        this.maintenanceCalories = maintenanceCalories;
        this.moderateDeficitCalories = moderateDeficitCalories;
        this.moderateSurplusCalories = moderateSurplusCalories;
    }

    public long getBmr() {
        return bmr;
    }

    public long getTdee() {
        return tdee;
    }

    public long getMaintenanceCalories() {
        return maintenanceCalories;
    }

    public long getModerateDeficitCalories() {
        return moderateDeficitCalories;
    }

    public long getModerateSurplusCalories() {
        return moderateSurplusCalories;
    }

    /**
     * Convert result to clean JSON string
     */
    public String toJson() {
        return String.format(
            "{\"bmr\":%d,\"tdee\":%d,\"maintenance_calories\":%d,\"moderate_deficit_calories\":%d,\"moderate_surplus_calories\":%d}",
            bmr, tdee, maintenanceCalories, moderateDeficitCalories, moderateSurplusCalories
        );
    }
}
