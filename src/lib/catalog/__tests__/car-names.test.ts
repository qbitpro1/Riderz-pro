import { expect, it } from "vitest";
import { findCars } from "../car-names";

const cars = ["Hyundai i20 Asta (2023)", "Maruti Suzuki Alto K10 Type III (2022)", "Mahindra XUV700", "Maruti Suzuki Wagon R (2019)", "Datsun GO+"].map((car) => ({ car }));
const found = (q: string) => findCars(cars, q).map((c) => cars.indexOf(c));

it("finds a car however it is written", () => {
  expect([found("i20"), found("XUV 700"), found("xuv700"), found("alto k-10"), found("wagonr"), found("2019 wagon"), found("go")]).toEqual([[0], [2], [2], [1], [3], [3], [4]]);
  expect(found("ferrari")).toEqual([]);
  expect(found("  ")).toHaveLength(5);
});
