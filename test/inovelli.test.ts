import { beforeEach, describe, expect, test, vi } from "vitest";
import * as zhc from "../src";
import type { Tz } from "../src/lib/types";
import { mockDevice } from "./utils";

describe("Inovelli converters", () => {
  describe("inovelli_parameters multi-property handling", () => {
    let device: ReturnType<typeof mockDevice>;
    let mockMeta: Tz.Meta;

    beforeEach(async () => {
      vi.clearAllMocks();

      // Mock a VZM31-SN device
      device = mockDevice({
        modelID: "VZM31-SN",
        manufacturerName: "Inovelli",
        endpoints: [{ ID: 1 }],
      });

      // Add write mock to endpoint (not included in base mockEndpoint)
      // @ts-expect-error adding mock
      device.endpoints[0].write = vi.fn();

      const definition = await zhc.findByDevice(device);

      mockMeta = {
        state: {},
        device,
        message: {},
        mapped: definition,
        options: {},
        endpoint_name: null,
        publish: null,
      };
    });

    test("should batch multiple properties into a single write call", async () => {
      const definition = await zhc.findByDevice(device);

      // Find the inovelli_parameters converter
      const converter = definition.toZigbee.find((c) =>
        c.key.includes("ledColorWhenOn"),
      );
      expect(converter).toBeDefined();

      // Simulate an MQTT message with multiple properties
      const metaWithMultipleProps = {
        ...mockMeta,
        message: {
          ledColorWhenOn: 85,
          ledColorWhenOff: 170,
        },
      };

      // Call the converter (only called once by zigbee2mqtt)
      await converter.convertSet(
        device.endpoints[0],
        "ledColorWhenOn",
        85,
        metaWithMultipleProps,
      );

      // Should have called write ONCE with both properties batched
      expect(device.endpoints[0].write).toHaveBeenCalledTimes(1);

      // Verify the payload contains both attributes
      const writeCall = (device.endpoints[0].write as ReturnType<typeof vi.fn>).mock.calls[0];
      const payload = writeCall[1];
      expect(Object.keys(payload)).toHaveLength(2);
    });

    test("should return state for all processed properties", async () => {
      const definition = await zhc.findByDevice(device);
      const converter = definition.toZigbee.find((c) =>
        c.key.includes("ledColorWhenOn"),
      );

      const metaWithMultipleProps = {
        ...mockMeta,
        message: {
          ledColorWhenOn: 85,
          ledColorWhenOff: 170,
        },
      };

      const result = await converter.convertSet(
        device.endpoints[0],
        "ledColorWhenOn",
        85,
        metaWithMultipleProps,
      );

      // Should return state for both properties
      expect(result.state).toHaveProperty("ledColorWhenOn", 85);
      expect(result.state).toHaveProperty("ledColorWhenOff", 170);
    });

    test("should ignore properties not handled by this converter", async () => {
      const definition = await zhc.findByDevice(device);
      const converter = definition.toZigbee.find((c) =>
        c.key.includes("ledColorWhenOn"),
      );

      const metaWithMixedProps = {
        ...mockMeta,
        message: {
          ledColorWhenOn: 85,
          state: "ON", // Not handled by inovelli_parameters
          brightness: 254, // Not handled by inovelli_parameters
        },
      };

      await converter.convertSet(
        device.endpoints[0],
        "ledColorWhenOn",
        85,
        metaWithMixedProps,
      );

      // Should only write once for ledColorWhenOn
      expect(device.endpoints[0].write).toHaveBeenCalledTimes(1);
    });

    test("should handle single property correctly", async () => {
      const definition = await zhc.findByDevice(device);
      const converter = definition.toZigbee.find((c) =>
        c.key.includes("ledColorWhenOn"),
      );

      const metaWithSingleProp = {
        ...mockMeta,
        message: {
          ledColorWhenOn: 85,
        },
      };

      const result = await converter.convertSet(
        device.endpoints[0],
        "ledColorWhenOn",
        85,
        metaWithSingleProp,
      );

      expect(device.endpoints[0].write).toHaveBeenCalledTimes(1);
      expect(result.state).toHaveProperty("ledColorWhenOn", 85);
    });
  });
});
