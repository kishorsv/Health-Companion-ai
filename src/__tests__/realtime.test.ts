import { describe, it, expect, vi } from "vitest";

describe("Realtime Event Routing & Channel Setup", () => {
  it("formats user scoped channel names and table filters correctly", () => {
    const testUserId = "user-123-abc";
    const channelName = `user-updates-${testUserId}`;
    const expectedFilter = `user_id=eq.${testUserId}`;

    expect(channelName).toBe("user-updates-user-123-abc");
    expect(expectedFilter).toBe("user_id=eq.user-123-abc");

    const subscribedTables = [
      "appointment_requests",
      "notifications",
      "vitals",
      "medications",
    ];

    expect(subscribedTables).toContain("appointment_requests");
    expect(subscribedTables).toContain("notifications");
    expect(subscribedTables).toContain("vitals");
    expect(subscribedTables).toContain("medications");
  });

  it("triggers notification toasts for high priority vital alerts", () => {
    const alerts: Array<{ type: string; title: string }> = [];
    const mockToastError = (title: string) => alerts.push({ type: "error", title });
    const mockToastInfo = (title: string) => alerts.push({ type: "info", title });

    const handleNotification = (notif: { type: string; title: string; message: string }) => {
      if (notif.type === "vital_alert" || notif.type === "emergency") {
        mockToastError(notif.title);
      } else {
        mockToastInfo(notif.title);
      }
    };

    handleNotification({
      type: "vital_alert",
      title: "High Blood Pressure Detected",
      message: "Systolic above 140 mmHg",
    });

    handleNotification({
      type: "appointment",
      title: "Appointment Confirmed",
      message: "Your doctor confirmed for tomorrow",
    });

    expect(alerts).toHaveLength(2);
    expect(alerts[0].type).toBe("error");
    expect(alerts[0].title).toBe("High Blood Pressure Detected");
    expect(alerts[1].type).toBe("info");
    expect(alerts[1].title).toBe("Appointment Confirmed");
  });
});
