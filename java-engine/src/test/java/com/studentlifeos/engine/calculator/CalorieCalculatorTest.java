package com.studentlifeos.engine.calculator;

import java.util.Objects;

/**
 * Lightweight, dependency-free unit tests for CalorieCalculator and CalorieResult.
 * Verifies formulas, bounds, invalid inputs, activity multipliers, and determinism.
 */
public class CalorieCalculatorTest {

    private static int passed = 0;
    private static int failed = 0;

    public static void main(String[] args) {
        System.out.println("=================================================");
        System.out.println(" CalorieCalculator Unit Test Suite");
        System.out.println("=================================================");

        testValidMaleCalculation();
        testValidFemaleCalculation();
        testAllSupportedActivityLevels();
        testInvalidAge();
        testInvalidHeight();
        testInvalidWeight();
        testInvalidActivityLevel();
        testBoundaryValidValues();
        testDeterministicResults();
        testJsonFormatting();

        System.out.println("=================================================");
        System.out.printf(" RESULTS: %d Passed | %d Failed%n", passed, failed);
        System.out.println("=================================================");

        if (failed > 0) {
            System.err.println("Some CalorieCalculator tests failed.");
            System.exit(1);
        } else {
            System.out.println("All CalorieCalculator tests passed successfully!");
            System.exit(0);
        }
    }

    private static void assertTrue(String testName, boolean condition) {
        if (condition) {
            System.out.println("  [PASS] " + testName);
            passed++;
        } else {
            System.err.println("  [FAIL] " + testName);
            failed++;
        }
    }

    private static void testValidMaleCalculation() {
        // 25yo Male, 180cm, 75kg, Moderate
        // BMR base = 10*75 + 6.25*180 - 5*25 = 750 + 1125 - 125 = 1750
        // Male BMR = 1750 + 5 = 1755
        // TDEE = 1755 * 1.55 = 2720.25 -> 2720
        CalorieResult res = CalorieCalculator.calculate(25, "male", 180.0, 75.0, "moderate");
        assertTrue("Valid male BMR equals 1755", res.getBmr() == 1755L);
        assertTrue("Valid male TDEE equals 2720", res.getTdee() == 2720L);
        assertTrue("Valid male maintenance equals TDEE (2720)", res.getMaintenanceCalories() == 2720L);
        assertTrue("Valid male deficit equals maintenance - 300 (2420)", res.getModerateDeficitCalories() == 2420L);
        assertTrue("Valid male surplus equals maintenance + 300 (3020)", res.getModerateSurplusCalories() == 3020L);
    }

    private static void testValidFemaleCalculation() {
        // 22yo Female, 165cm, 58kg, Light
        // BMR base = 10*58 + 6.25*165 - 5*22 = 580 + 1031.25 - 110 = 1501.25
        // Female BMR = 1501.25 - 161 = 1340.25 -> 1340
        // TDEE = 1340.25 * 1.375 = 1842.84 -> 1843
        CalorieResult res = CalorieCalculator.calculate(22, "female", 165.0, 58.0, "light");
        assertTrue("Valid female BMR equals 1340", res.getBmr() == 1340L);
        assertTrue("Valid female TDEE equals 1843", res.getTdee() == 1843L);
        assertTrue("Valid female maintenance equals 1843", res.getMaintenanceCalories() == 1843L);
        assertTrue("Valid female deficit equals 1543", res.getModerateDeficitCalories() == 1543L);
        assertTrue("Valid female surplus equals 2143", res.getModerateSurplusCalories() == 2143L);
    }

    private static void testAllSupportedActivityLevels() {
        // Test all 5 multipliers on a base calculation (20yo Male, 175cm, 70kg, BMR base = 10*70 + 6.25*175 - 5*20 = 700 + 1093.75 - 100 = 1693.75 + 5 = 1698.75)
        double bmr = 1698.75;

        CalorieResult sed = CalorieCalculator.calculate(20, "male", 175.0, 70.0, "sedentary");
        assertTrue("Activity sedentary multiplier (1.20)", sed.getTdee() == Math.round(bmr * 1.20));

        CalorieResult light = CalorieCalculator.calculate(20, "male", 175.0, 70.0, "light");
        assertTrue("Activity light multiplier (1.375)", light.getTdee() == Math.round(bmr * 1.375));

        CalorieResult mod = CalorieCalculator.calculate(20, "male", 175.0, 70.0, "moderate");
        assertTrue("Activity moderate multiplier (1.55)", mod.getTdee() == Math.round(bmr * 1.55));

        CalorieResult very = CalorieCalculator.calculate(20, "male", 175.0, 70.0, "very_active");
        assertTrue("Activity very_active multiplier (1.725)", very.getTdee() == Math.round(bmr * 1.725));

        CalorieResult ext = CalorieCalculator.calculate(20, "male", 175.0, 70.0, "extremely_active");
        assertTrue("Activity extremely_active multiplier (1.90)", ext.getTdee() == Math.round(bmr * 1.90));
    }

    private static void testInvalidAge() {
        boolean caughtUnder = false;
        try {
            CalorieCalculator.calculate(12, "male", 175.0, 70.0, "moderate");
        } catch (IllegalArgumentException e) {
            caughtUnder = e.getMessage().contains("Age must be between 13 and 100");
        }
        assertTrue("Reject age < 13", caughtUnder);

        boolean caughtOver = false;
        try {
            CalorieCalculator.calculate(101, "male", 175.0, 70.0, "moderate");
        } catch (IllegalArgumentException e) {
            caughtOver = e.getMessage().contains("Age must be between 13 and 100");
        }
        assertTrue("Reject age > 100", caughtOver);
    }

    private static void testInvalidHeight() {
        boolean caughtLow = false;
        try {
            CalorieCalculator.calculate(25, "male", 49.9, 70.0, "moderate");
        } catch (IllegalArgumentException e) {
            caughtLow = e.getMessage().contains("Height must be between 50 and 250");
        }
        assertTrue("Reject height < 50cm", caughtLow);

        boolean caughtHigh = false;
        try {
            CalorieCalculator.calculate(25, "male", 250.1, 70.0, "moderate");
        } catch (IllegalArgumentException e) {
            caughtHigh = e.getMessage().contains("Height must be between 50 and 250");
        }
        assertTrue("Reject height > 250cm", caughtHigh);

        boolean caughtNaN = false;
        try {
            CalorieCalculator.calculate(25, "male", Double.NaN, 70.0, "moderate");
        } catch (IllegalArgumentException e) {
            caughtNaN = true;
        }
        assertTrue("Reject height NaN", caughtNaN);

        boolean caughtInf = false;
        try {
            CalorieCalculator.calculate(25, "male", Double.POSITIVE_INFINITY, 70.0, "moderate");
        } catch (IllegalArgumentException e) {
            caughtInf = true;
        }
        assertTrue("Reject height Infinity", caughtInf);
    }

    private static void testInvalidWeight() {
        boolean caughtLow = false;
        try {
            CalorieCalculator.calculate(25, "female", 160.0, 19.9, "moderate");
        } catch (IllegalArgumentException e) {
            caughtLow = e.getMessage().contains("Weight must be between 20 and 300");
        }
        assertTrue("Reject weight < 20kg", caughtLow);

        boolean caughtHigh = false;
        try {
            CalorieCalculator.calculate(25, "female", 160.0, 300.1, "moderate");
        } catch (IllegalArgumentException e) {
            caughtHigh = e.getMessage().contains("Weight must be between 20 and 300");
        }
        assertTrue("Reject weight > 300kg", caughtHigh);

        boolean caughtNaN = false;
        try {
            CalorieCalculator.calculate(25, "female", 160.0, Double.NaN, "moderate");
        } catch (IllegalArgumentException e) {
            caughtNaN = true;
        }
        assertTrue("Reject weight NaN", caughtNaN);

        boolean caughtInf = false;
        try {
            CalorieCalculator.calculate(25, "female", 160.0, Double.NEGATIVE_INFINITY, "moderate");
        } catch (IllegalArgumentException e) {
            caughtInf = true;
        }
        assertTrue("Reject weight Infinity", caughtInf);
    }

    private static void testInvalidActivityLevel() {
        boolean caughtNull = false;
        try {
            CalorieCalculator.calculate(25, "male", 175.0, 70.0, null);
        } catch (IllegalArgumentException e) {
            caughtNull = e.getMessage().contains("Activity level is required");
        }
        assertTrue("Reject null activity level", caughtNull);

        boolean caughtEmpty = false;
        try {
            CalorieCalculator.calculate(25, "male", 175.0, 70.0, "   ");
        } catch (IllegalArgumentException e) {
            caughtEmpty = e.getMessage().contains("Activity level is required");
        }
        assertTrue("Reject empty activity level", caughtEmpty);

        boolean caughtUnknown = false;
        try {
            CalorieCalculator.calculate(25, "male", 175.0, 70.0, "super_hero");
        } catch (IllegalArgumentException e) {
            caughtUnknown = e.getMessage().contains("Invalid activity level: super_hero");
        }
        assertTrue("Reject unknown activity level", caughtUnknown);
    }

    private static void testBoundaryValidValues() {
        CalorieResult minBounds = CalorieCalculator.calculate(13, "male", 50.0, 20.0, "sedentary");
        assertTrue("Accept min boundary values (13yo, 50cm, 20kg)", minBounds != null && minBounds.getBmr() > 0);

        CalorieResult maxBounds = CalorieCalculator.calculate(100, "female", 250.0, 300.0, "extremely_active");
        assertTrue("Accept max boundary values (100yo, 250cm, 300kg)", maxBounds != null && maxBounds.getBmr() > 0);
    }

    private static void testDeterministicResults() {
        CalorieResult r1 = CalorieCalculator.calculate(24, "male", 182.0, 78.0, "moderate");
        CalorieResult r2 = CalorieCalculator.calculate(24, "male", 182.0, 78.0, "moderate");

        assertTrue("Deterministic equals()", r1.equals(r2));
        assertTrue("Deterministic hashCode()", r1.hashCode() == r2.hashCode());
        assertTrue("Deterministic toJson()", Objects.equals(r1.toJson(), r2.toJson()));
    }

    private static void testJsonFormatting() {
        CalorieResult res = new CalorieResult(1700, 2500, 2500, 2200, 2800);
        String expected = "{\"bmr\":1700,\"tdee\":2500,\"maintenance_calories\":2500,\"moderate_deficit_calories\":2200,\"moderate_surplus_calories\":2800}";
        assertTrue("CalorieResult toJson format", expected.equals(res.toJson()));
    }
}
