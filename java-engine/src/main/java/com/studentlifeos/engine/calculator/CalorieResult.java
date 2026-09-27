package com.studentlifeos.engine.calculator;

import java.util.Locale;
import java.util.Objects;

/**
 * Structured immutable model representing BMR, TDEE, and calorie target calculation results.
 * Guarantees clean, deterministic JSON serialization.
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
     * Convert result to clean, deterministic JSON string formatted for Node.js API consumption.
     */
    public String toJson() {
        return String.format(
            Locale.ROOT,
            "{\"bmr\":%d,\"tdee\":%d,\"maintenance_calories\":%d,\"moderate_deficit_calories\":%d,\"moderate_surplus_calories\":%d}",
            bmr, tdee, maintenanceCalories, moderateDeficitCalories, moderateSurplusCalories
        );
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        CalorieResult that = (CalorieResult) o;
        return bmr == that.bmr &&
               tdee == that.tdee &&
               maintenanceCalories == that.maintenanceCalories &&
               moderateDeficitCalories == that.moderateDeficitCalories &&
               moderateSurplusCalories == that.moderateSurplusCalories;
    }

    @Override
    public int hashCode() {
        return Objects.hash(bmr, tdee, maintenanceCalories, moderateDeficitCalories, moderateSurplusCalories);
    }

    @Override
    public String toString() {
        return toJson();
    }
}
