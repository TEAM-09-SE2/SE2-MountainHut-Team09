import { BadRequestError } from "../errors/ErrorClass.js";
import { createSlot, copySlot, getSlotById, copyWeek, listMenus, updateSlotMenu } from "../services/slot.service.js";
import { isPositivePostgresInteger } from "../utils/reservationValidation.js";


//Check if the date is valid
function isValidDateTime(value) {
    const ISO_DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:\d{2})$/;
    if (typeof value !== "string") {
        return false;
    }

    const match = value.match(ISO_DATE_TIME_PATTERN);
    if (!match) {
        return false;
    }

    const date = value.slice(0, 10);
    const parsedDate = new Date(`${date}T00:00:00Z`);
    return Number.isFinite(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === date && !Number.isNaN(Date.parse(value));
}

//Validate the input for createSlotController
function validateCreateSlotInput(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new BadRequestError("The request body must be an object.", "INVALID_INPUT");
    }

    if (!isValidDateTime(input.startAt) || !isValidDateTime(input.endAt)) {
        throw new BadRequestError("startAt and endAt must be valid ISO 8601 date-times.", "INVALID_INPUT");
    }

    if (Date.parse(input.endAt) <= Date.parse(input.startAt)) {
        throw new BadRequestError("endAt must be after startAt.", "INVALID_INPUT");
    }

    const hasTables = Object.hasOwn(input, "tables");
    const hasCopySource = Object.hasOwn(input, "copyTablesFromSlotId");
    if (hasTables === hasCopySource) {
        throw new BadRequestError("Provide exactly one field between tables and copyTablesFromSlotId.", "INVALID_INPUT");
    }

    //Case: tables field is present
    if (hasTables) {
        if (!Array.isArray(input.tables) || input.tables.length === 0) {
            throw new BadRequestError("tables field must be a non-empty array.", "INVALID_INPUT");
        }

        const tableNumbers = new Set();
        for (const table of input.tables) {
            if (!table || typeof table !== "object" || !isPositivePostgresInteger(table.tableNumber) || !isPositivePostgresInteger(table.seats)) {
                throw new BadRequestError("Each table must have a positive tableNumber and seats fields.", "INVALID_INPUT");
            }

            if (tableNumbers.has(table.tableNumber)) {
                throw new BadRequestError(
                    "tableNumber values must be unique.",
                    "INVALID_INPUT",
                );
            }
            tableNumbers.add(table.tableNumber);
        }
    }
    //Case: copyTablesFromSlotId field is present
    else if (!isPositivePostgresInteger(input.copyTablesFromSlotId)) {
        throw new BadRequestError("copyTablesFromSlotId must be a positive integer.", "INVALID_INPUT");
    }
}

async function createSlotController(request, response, next) {
    try {

        validateCreateSlotInput(request.body);

        let slot;
        //Case: copyTablesFromSlotId field is present
        if (Object.hasOwn(request.body, "copyTablesFromSlotId")) {
            slot = await copySlot(request.body, request.user.id);
        }
        //Case: tables field is present
        else {
            slot = await createSlot(request.body, request.user.id);
        }

        return response.status(201).json(slot);
    } catch (error) {
        return next(error);
    }
}

async function getSlotByIdController(request, response, next) {
    try {
        if (typeof request.params.id !== "string") {
            throw new BadRequestError("id must be present.", "INVALID_INPUT");
        }
        const slotId = Number(request.params.id.trim());
        if (!isPositivePostgresInteger(slotId)) {
            throw new BadRequestError("id must be a positive integer.", "INVALID_INPUT");
        }

        const slot = await getSlotById(slotId);
        return response.status(200).json(slot);
    } catch (error) {
        return next(error);
    }
}

//YYYY-MM-DD, a real calendar day, and a Monday
function isMonday(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && date.getUTCDay() === 1;
}

const MAX_COPY_WEEKS = 12;

//Validate the body of POST /slots/copy-week and apply the defaults (weeks = 1, copyMenus = false)
function validateCopyWeekInput(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new BadRequestError("The request body must be an object.", "INVALID_INPUT");
    }

    if (!isMonday(input.sourceWeekStart) || !isMonday(input.targetWeekStart)) {
        throw new BadRequestError("sourceWeekStart and targetWeekStart must be Mondays, format YYYY-MM-DD.", "INVALID_INPUT");
    }

    const weeks = input.weeks === undefined ? 1 : input.weeks;
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_COPY_WEEKS) {
        throw new BadRequestError(`weeks must be an integer from 1 to ${MAX_COPY_WEEKS}.`, "INVALID_INPUT");
    }

    const copyMenus = input.copyMenus === undefined ? false : input.copyMenus;
    if (typeof copyMenus !== "boolean") {
        throw new BadRequestError("copyMenus must be a boolean.", "INVALID_INPUT");
    }

    return { sourceWeekStart: input.sourceWeekStart, targetWeekStart: input.targetWeekStart, weeks, copyMenus };
}

//staff only: copy the slots of a week, with their tables, into the following weeks
async function copyWeekController(request, response, next) {
    try {
        const input = validateCopyWeekInput(request.body);
        const result = await copyWeek(input, request.user.id);
        return response.status(201).json(result);
    } catch (error) {
        return next(error);
    }
}

export { createSlotController, getSlotByIdController, copyWeekController, updateSlotMenuController, listMenusController };
async function updateSlotMenuController(request, response) {
    const { id } = request.params;
    const slotId = /^\d+$/.test(id) ? Number(id) : Number.NaN;
    if (!isPositivePostgresInteger(slotId)) {
        throw new BadRequestError("id must be a positive integer.", "INVALID_INPUT");
    }

    const slotMenu = await updateSlotMenu(slotId, request.body?.menu);
    return response.json(slotMenu);
}

async function listMenusController(request, response) {
    return response.json(await listMenus());
}

export { createSlotController, getSlotByIdController, updateSlotMenuController, listMenusController };
