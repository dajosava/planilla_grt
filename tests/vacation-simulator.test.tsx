/** @vitest-environment jsdom */
import {cleanup,fireEvent,render,screen} from "@testing-library/react";
import {afterEach,describe,expect,it} from "vitest";
import {VacationSimulator} from "../src/components/vacation-simulator";

afterEach(()=>cleanup());

describe("VacationSimulator",()=>{
 it("proyecta el saldo del ejemplo de 90 días",()=>{
  render(<VacationSimulator initialBalance={8}/>);
  expect(screen.getByText("11.09 días")).toBeInTheDocument();
  expect(screen.getByText("+3.09 días")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Vacaciones disfrutadas"),{target:{value:"2"}});
  expect(screen.getByText("9.09 días")).toBeInTheDocument();
 });
});
