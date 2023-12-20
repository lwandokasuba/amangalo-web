/* eslint-disable react/jsx-props-no-spreading */
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker as MuiDatePicker, DatePickerProps as MuiDatePickerProps, LocalizationProvider } from '@mui/x-date-pickers';
import React, { Dispatch, SetStateAction } from 'react';
import { Dayjs } from 'dayjs';

export interface DatePickerProps extends MuiDatePickerProps<Dayjs> {
  setValue: Dispatch<SetStateAction<string | undefined>>;
}

export function DatePicker(props: DatePickerProps) {
  const { setValue } = props;
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <MuiDatePicker
        sx={{ width: '100%' }}
        onChange={(newValue) => {
          if (newValue) setValue(newValue.valueOf().toString());
        }}
        format="DD/MM/YYYY"
        {...props}
      />
    </LocalizationProvider>
  );
}
